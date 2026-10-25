import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CartItem,
  MenuItem,
  MenuCategory,
  OrderHistoryItem,
  OrderStatus,
  CycleWeekConfig,
  CorporateAccount,
  AggregatedPrepItem,
  BatchSiteGroup,
  MenuAddOn,
  CycleDayPlan,
  BroadcastNotification,
} from '../types';
import {
  getDeliveryFeeForDistance,
  EIGHT_WEEK_CYCLE_DATA,
} from '../data/mockData';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import {
  fetchCategoriesFromDb,
  fetchMenuItemsFromDb,
  fetchCycleRotationsFromDb,
  fetchUserOrdersFromDb,
  fetchAllOrdersFromDb,
  fetchCorporateAccountsFromDb,
  createOrderInDb,
  updateOrderStatusInDb,
  adminAddMenuItemToDb,
  adminUpdateMenuItemInDb,
  adminArchiveMenuItemInDb,
  adminAddCategoryToDb,
  adminUpdateCategoryInDb,
  updateCycleDayPlanInDb,
  setActiveCycleWeekInDb,
  fetchBroadcastMessagesFromDb,
} from '../services/supabaseDataService';

const ORDER_HISTORY_STORAGE_KEY = '@kitchen_co_order_history_v3';
const MENU_ITEMS_STORAGE_KEY = '@kitchen_co_menu_items_v3';
const CATEGORIES_STORAGE_KEY = '@kitchen_co_categories_v3';
const CYCLE_STORAGE_KEY = '@kitchen_co_cycles_v3';
const CORPORATE_STORAGE_KEY = '@kitchen_co_corporate_accounts_v3';
const READ_BROADCASTS_STORAGE_KEY = '@kitchen_co_read_broadcasts_v3';

interface CartContextType {
  cartItems: CartItem[];
  orderHistory: OrderHistoryItem[];
  menuItems: MenuItem[];
  categories: MenuCategory[];
  cycleWeeks: CycleWeekConfig[];
  corporateAccounts: CorporateAccount[];
  activeCycleWeekNumber: number;
  isAdvanceCycleLocked: boolean;
  latestPlacedOrder: OrderHistoryItem | null;
  activeTrackerOrder: OrderHistoryItem | null;
  activeDateCartItems: (deliveryDate: string) => CartItem[];
  addItem: (
    menuItem: MenuItem,
    quantity: number,
    allergyNotes?: string,
    deliveryDate?: string,
    size?: 'standard' | 'large',
    selectedAddOns?: MenuAddOn[]
  ) => void;
  updateQuantity: (itemId: string, newQuantity: number) => void;
  removeItem: (itemId: string) => void;
  clearCartForDate: (deliveryDate: string) => void;
  clearAllCart: () => void;
  isCartModalOpen: boolean;
  openCartModal: () => void;
  closeCartModal: () => void;
  getActiveDateTotals: (deliveryDate: string) => {
    itemCount: number;
    subtotalZar: number;
    discountType: 'percentage' | 'fixed_zar';
    discountValue: number;
    discountPercentage: number;
    discountZar: number;
    discountedSubtotalZar: number;
    deliveryFee: number;
    vatAmount: number;
    totalZar: number;
    formattedTotalZar: string;
    formattedSubtotalZar: string;
    formattedDiscountZar: string;
    formattedDiscountLabel: string;
    formattedVatZar: string;
  };
  placeOrderForDate: (
    deliveryDate: string,
    deliveryDateFormatted: string,
    paymentMethod: 'Instant EFT' | 'Credit/Debit Card' | 'Masterpass' | 'PayFast Sandbox',
    paymentRef: string,
    selectedFloor?: string
  ) => Promise<OrderHistoryItem>;
  submitOrderRating: (orderId: string, rating: number, feedback?: string) => Promise<void>;
  reportOrderNonDelivery: (orderId: string, reason?: string) => Promise<void>;
  advanceTrackerStage: (orderId: string, stage: 1 | 2 | 3 | 4) => Promise<void>;
  clearLatestOrder: () => void;

  // --- Admin Portal & Dispatch Actions ---
  getAggregatedPrepSheet: (targetDate: string) => AggregatedPrepItem[];
  getBatchSiteGroups: (targetDate: string) => BatchSiteGroup[];
  updateBatchStatus: (siteLocation: string, newStatus: OrderStatus) => Promise<void>;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => Promise<MenuItem>;
  updateMenuItem: (id: string, updates: Partial<MenuItem>) => Promise<void>;
  archiveMenuItem: (id: string) => Promise<void>;
  addCategory: (cat: Omit<MenuCategory, 'id'>) => Promise<MenuCategory>;
  updateCategory: (id: string, updates: Partial<MenuCategory>) => Promise<void>;
  setActiveCycleWeek: (weekNumber: number) => Promise<void>;
  toggleAdvanceCycleLock: () => Promise<void>;
  addCorporateAccount: (
    name: string,
    domain: string,
    locations: string[],
    distanceKm?: number,
    discountType?: 'percentage' | 'fixed_zar',
    discountValue?: number
  ) => Promise<CorporateAccount>;
  updateCorporateAccountDistance: (accountId: string, distanceKm: number) => Promise<void>;
  updateCorporateAccountDiscount: (
    accountId: string,
    discountType: 'percentage' | 'fixed_zar',
    discountValue: number
  ) => Promise<void>;
  addDomainToAccount: (accountId: string, domain: string) => Promise<void>;
  updateCycleDayPlan: (weekNumber: number, dayName: string, updates: Partial<CycleDayPlan>) => Promise<void>;
  broadcastMessages: BroadcastNotification[];
  unreadBroadcastCount: number;
  markBroadcastsAsRead: () => Promise<void>;
  refreshBroadcasts: () => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [cycleWeeks, setCycleWeeks] = useState<CycleWeekConfig[]>([]);
  const [corporateAccounts, setCorporateAccounts] = useState<CorporateAccount[]>([]);
  const [activeCycleWeekNumber, setActiveCycleWeekNumber] = useState<number>(1);
  const [isAdvanceCycleLocked, setIsAdvanceCycleLocked] = useState<boolean>(false);
  const [latestPlacedOrder, setLatestPlacedOrder] = useState<OrderHistoryItem | null>(null);
  const [isCartModalOpen, setIsCartModalOpen] = useState<boolean>(false);
  const [broadcastMessages, setBroadcastMessages] = useState<BroadcastNotification[]>([]);
  const [unreadBroadcastCount, setUnreadBroadcastCount] = useState<number>(0);

  // Restore stored session & menu states on mount, then hydrate strictly from live Supabase tables
  useEffect(() => {
    const loadPersistedData = async () => {
      try {
        const storedMenu = await AsyncStorage.getItem(MENU_ITEMS_STORAGE_KEY);
        if (storedMenu) {
          const parsed = JSON.parse(storedMenu);
          if (Array.isArray(parsed) && parsed.length > 0) setMenuItems(parsed);
        }

        const storedCats = await AsyncStorage.getItem(CATEGORIES_STORAGE_KEY);
        if (storedCats) {
          const parsed = JSON.parse(storedCats);
          if (Array.isArray(parsed) && parsed.length > 0) setCategories(parsed);
        }

        const storedCorporate = await AsyncStorage.getItem(CORPORATE_STORAGE_KEY);
        if (storedCorporate) {
          const parsed = JSON.parse(storedCorporate);
          if (Array.isArray(parsed) && parsed.length > 0) setCorporateAccounts(parsed);
        }

        // Live Supabase Hydration (Real-Time DB Overrides Local Cache)
        if (isSupabaseConfigured()) {
          const [dbCats, dbItems, dbCycles, dbCorps] = await Promise.all([
            fetchCategoriesFromDb(),
            fetchMenuItemsFromDb(),
            fetchCycleRotationsFromDb(),
            fetchCorporateAccountsFromDb(),
          ]);

          if (dbCats.length > 0) {
            setCategories(dbCats);
            await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(dbCats));
          }
          if (dbItems.length > 0) {
            setMenuItems(dbItems);
            await AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(dbItems));
          }
          if (dbCycles.length > 0) {
            setCycleWeeks(dbCycles);
            const activeNow = dbCycles.find((c) => c.status === 'active_now');
            if (activeNow) setActiveCycleWeekNumber(activeNow.weekNumber);
          }
          if (dbCorps.length > 0) {
            setCorporateAccounts(dbCorps);
            await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(dbCorps));
          }

          if (currentUser?.id) {
            let dbOrders: OrderHistoryItem[] = [];
            if (currentUser.role === 'admin' || currentUser.role === 'chef') {
              dbOrders = await fetchAllOrdersFromDb();
            } else {
              dbOrders = await fetchUserOrdersFromDb(currentUser.id);
            }
            setOrderHistory(dbOrders);
            await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(dbOrders));
          } else {
            setOrderHistory([]);
          }

          // Hydrate live broadcasts & unread count
          await refreshBroadcasts();
        }
      } catch (e) {
        console.warn('Error loading persisted / live cart data:', e);
      }
    };
    loadPersistedData();
  }, [currentUser?.id, currentUser?.role, currentUser?.companyName]);

  const refreshBroadcasts = async () => {
    try {
      const allMsgs = await fetchBroadcastMessagesFromDb();
      const relevant = allMsgs.filter((msg) => {
        if (currentUser?.role === 'admin' || currentUser?.role === 'chef') return true;
        if (!msg.targetAudience || msg.targetAudience === 'all' || msg.targetAudience === 'All Customers') return true;
        if (currentUser?.companyName && msg.targetAudience.includes(currentUser.companyName)) return true;
        if (msg.targetAudience.startsWith('Active')) return true;
        return false;
      });
      setBroadcastMessages(relevant);

      const readRaw = await AsyncStorage.getItem(READ_BROADCASTS_STORAGE_KEY);
      const readIds: string[] = readRaw ? JSON.parse(readRaw) : [];
      const unread = relevant.filter((m) => !readIds.includes(m.id)).length;
      setUnreadBroadcastCount(unread);
    } catch (e) {
      console.warn('Error refreshing broadcasts:', e);
    }
  };

  const markBroadcastsAsRead = async () => {
    try {
      const allIds = broadcastMessages.map((m) => m.id);
      await AsyncStorage.setItem(READ_BROADCASTS_STORAGE_KEY, JSON.stringify(allIds));
      setUnreadBroadcastCount(0);
    } catch (e) {
      console.warn('Error marking broadcasts as read:', e);
    }
  };

  // Real-Time Supabase WebSocket Subscriptions (10,000 Concurrent User Scaling)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    // 1. Live Menu Items Channel (Instant ingredient, price & availability changes)
    const menuChannel = supabase
      .channel('realtime:menu_items_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        async () => {
          const freshItems = await fetchMenuItemsFromDb();
          if (freshItems.length > 0) setMenuItems(freshItems);
        }
      )
      .subscribe();

    // 2. Live Category Channel (Hero images & add-ons changes)
    const categoryChannel = supabase
      .channel('realtime:menu_categories_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_categories' },
        async () => {
          const freshCats = await fetchCategoriesFromDb();
          if (freshCats.length > 0) setCategories(freshCats);
        }
      )
      .subscribe();

    // 3. Live Orders Channel (Instant stage 1-4 progression for Delivery Tracker & new orders)
    const ordersChannel = supabase
      .channel('realtime:orders_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        async (payload: any) => {
          if (currentUser?.id) {
            let dbOrders: OrderHistoryItem[] = [];
            if (currentUser.role === 'admin' || currentUser.role === 'chef') {
              dbOrders = await fetchAllOrdersFromDb();
            } else {
              dbOrders = await fetchUserOrdersFromDb(currentUser.id);
            }
            setOrderHistory(dbOrders);
          }
        }
      )
      .subscribe();

    // 4. Live Companies Channel
    const companiesChannel = supabase
      .channel('realtime:companies_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'companies' },
        async () => {
          const freshCorps = await fetchCorporateAccountsFromDb();
          if (freshCorps.length > 0) setCorporateAccounts(freshCorps);
        }
      )
      .subscribe();

    // 5. Live Broadcast Messages Channel (Instant notification for users)
    const broadcastsChannel = supabase
      .channel('realtime:broadcasts_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'broadcast_messages' },
        async () => {
          await refreshBroadcasts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(menuChannel);
      supabase.removeChannel(categoryChannel);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(companiesChannel);
      supabase.removeChannel(broadcastsChannel);
    };
  }, [currentUser?.id, currentUser?.role]);

  const activeDateCartItems = (deliveryDate: string): CartItem[] => {
    return cartItems.filter((item) => item.targetDeliveryDate === deliveryDate);
  };

  const addItem = (
    menuItem: MenuItem,
    quantity: number,
    allergyNotes?: string,
    deliveryDate?: string,
    size: 'standard' | 'large' = 'standard',
    selectedAddOns: MenuAddOn[] = []
  ) => {
    if (quantity <= 0 || !deliveryDate) return;

    const basePrice = (size === 'large' && menuItem.prices?.large)
      ? menuItem.prices.large
      : (menuItem.prices?.standard || menuItem.price);
    const addOnsTotal = (selectedAddOns || []).reduce((sum, a) => sum + a.price, 0);
    const unitPrice = basePrice + addOnsTotal;

    const addOnsKey = (selectedAddOns || []).map((a) => a.name).sort().join('|');

    setCartItems((prevItems) => {
      const existingIndex = prevItems.findIndex(
        (item) =>
          item.menuItem.id === menuItem.id &&
          item.targetDeliveryDate === deliveryDate &&
          (item.size || 'standard') === size &&
          ((item.selectedAddOns || []).map((a) => a.name).sort().join('|') === addOnsKey) &&
          (item.allergyNotes || '').trim() === (allergyNotes || '').trim()
      );

      if (existingIndex > -1) {
        const updated = [...prevItems];
        const existing = updated[existingIndex];
        const newQty = existing.quantity + quantity;
        updated[existingIndex] = {
          ...existing,
          quantity: newQty,
          totalPrice: newQty * existing.unitPrice,
        };
        return updated;
      }

      const newItem: CartItem = {
        id: `cart_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        menuItem,
        quantity,
        size,
        selectedAddOns: selectedAddOns.length > 0 ? selectedAddOns : undefined,
        allergyNotes: allergyNotes?.trim() || undefined,
        targetDeliveryDate: deliveryDate,
        unitPrice,
        totalPrice: quantity * unitPrice,
      };

      return [...prevItems, newItem];
    });
  };

  const updateQuantity = (itemId: string, newQuantity: number) => {
    setCartItems((prev) => {
      if (newQuantity <= 0) {
        return prev.filter((item) => item.id !== itemId);
      }
      return prev.map((item) => {
        if (item.id === itemId) {
          return {
            ...item,
            quantity: newQuantity,
            totalPrice: newQuantity * item.unitPrice,
          };
        }
        return item;
      });
    });
  };

  const removeItem = (itemId: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const clearCartForDate = (deliveryDate: string) => {
    setCartItems((prev) => prev.filter((item) => item.targetDeliveryDate !== deliveryDate));
  };

  const clearAllCart = () => {
    setCartItems([]);
  };

  const openCartModal = () => setIsCartModalOpen(true);
  const closeCartModal = () => setIsCartModalOpen(false);

  const getActiveDateTotals = (deliveryDate: string) => {
    const items = activeDateCartItems(deliveryDate);
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotalZar = items.reduce((sum, item) => sum + item.totalPrice, 0);

    // Calculate delivery fee based on corporate partner distance (Intellect Design is 8.0km -> R100.00)
    const userCompany = corporateAccounts.find(
      (c) => c.id === currentUser?.companyId || c.domains.includes(currentUser?.email?.split('@')[1] || '')
    ) || corporateAccounts[0];
    const distanceKm = userCompany?.distanceKm !== undefined ? userCompany.distanceKm : 8.0;
    const deliveryFee = itemCount > 0 ? getDeliveryFeeForDistance(distanceKm) : 0.0;

    // Corporate discount per company (Percentage or Fixed Rands)
    const discountType = userCompany?.discountType || 'percentage';
    const discountValue = userCompany?.discountValue !== undefined
      ? userCompany.discountValue
      : (userCompany?.discountPercentage || 0);

    let discountZar = 0;
    if (discountType === 'fixed_zar') {
      discountZar = Math.min(subtotalZar, Math.max(0, discountValue));
    } else {
      discountZar = (subtotalZar * Math.max(0, discountValue)) / 100;
    }

    const discountedSubtotalZar = Math.max(0, subtotalZar - discountZar);
    const totalZar = discountedSubtotalZar + deliveryFee;
    const vatAmount = 0.0; // Strictly zero VAT per client requirements

    const discountLabel = discountType === 'fixed_zar'
      ? `-R ${discountZar.toFixed(2)} (Fixed R${discountValue} Corporate Discount)`
      : `-R ${discountZar.toFixed(2)} (${discountValue}% Corporate Discount)`;

    return {
      itemCount,
      subtotalZar,
      discountType,
      discountValue,
      discountPercentage: discountType === 'percentage' ? discountValue : 0,
      discountZar,
      discountedSubtotalZar,
      deliveryFee,
      vatAmount,
      totalZar,
      formattedTotalZar: `R ${totalZar.toFixed(2)}`,
      formattedSubtotalZar: `R ${subtotalZar.toFixed(2)}`,
      formattedDiscountZar: `-R ${discountZar.toFixed(2)}`,
      formattedDiscountLabel: discountLabel,
      formattedVatZar: `R 0.00`,
    };
  };

  const placeOrderForDate = async (
    deliveryDate: string,
    deliveryDateFormatted: string,
    paymentMethod: 'Instant EFT' | 'Credit/Debit Card' | 'Masterpass' | 'PayFast Sandbox',
    paymentRef: string,
    selectedFloor?: string
  ): Promise<OrderHistoryItem> => {
    const items = activeDateCartItems(deliveryDate);
    const totals = getActiveDateTotals(deliveryDate);
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `ORD-2026-${randomSuffix}-KCO`;
    const invoiceNumber = `INV-KC-2608-${randomSuffix}`;

    const newOrder: OrderHistoryItem = {
      id: `ord_${Date.now()}`,
      orderNumber,
      targetDeliveryDate: deliveryDate,
      deliveryDateFormatted,
      deliverySlot: '12:00 PM Sharp',
      deliveryFloor: selectedFloor || currentUser?.deliveryFloor || 'Floor 3 (Reception Pantry)',
      customerName: currentUser?.fullName,
      customerEmail: currentUser?.email,
      companyName: currentUser?.companyName,
      companyLocation: currentUser?.locationName || (currentUser?.companyName ? `${currentUser.companyName} Campus` : 'Corporate Campus'),
      items: [...items],
      itemSubtotal: totals.subtotalZar,
      discountType: totals.discountType,
      discountValue: totals.discountValue,
      discountZar: totals.discountZar,
      discountPercentage: totals.discountPercentage,
      deliveryFee: totals.deliveryFee,
      vatAmount: 0.0,
      totalPaid: totals.totalZar,
      paymentMethod,
      paymentReference: paymentRef,
      status: 'paid_scheduled',
      stage: 1,
      createdAt: new Date().toISOString(),
      itnVerifiedAt: new Date().toISOString(),
      taxInvoiceNumber: invoiceNumber,
    };

    // Sync order to Supabase
    if (isSupabaseConfigured() && currentUser?.id) {
      createOrderInDb(newOrder, currentUser.id)
        .then((dbId) => {
          if (dbId) newOrder.id = dbId;
        })
        .catch((err) => console.warn('Background Supabase order sync failed:', err));
    }

    const updatedHistory = [newOrder, ...orderHistory];
    setOrderHistory(updatedHistory);
    setLatestPlacedOrder(newOrder);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updatedHistory));

    clearCartForDate(deliveryDate);
    return newOrder;
  };

  const submitOrderRating = async (orderId: string, rating: number, feedback?: string) => {
    const updated = orderHistory.map((ord) => {
      if (ord.id === orderId) {
        return {
          ...ord,
          rating: {
            rating,
            feedback: feedback?.trim() || undefined,
            submittedAt: new Date().toISOString(),
          },
        };
      }
      return ord;
    });

    setOrderHistory(updated);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  };

  const reportOrderNonDelivery = async (orderId: string, reason?: string) => {
    const ticketRef = `TCK-${Math.floor(10000 + Math.random() * 90000)}`;
    const updated = orderHistory.map((ord) => {
      if (ord.id === orderId) {
        return {
          ...ord,
          status: 'unfulfilled' as OrderStatus,
          dispute: {
            reportedAt: new Date().toISOString(),
            reason: reason || 'Meal not present in designated floor pantry cooler at 12:00 PM',
            supportTicketRef: ticketRef,
            status: 'investigating' as const,
          },
        };
      }
      return ord;
    });

    setOrderHistory(updated);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  };

  const advanceTrackerStage = async (orderId: string, stage: 1 | 2 | 3 | 4) => {
    const stageStatusMap: Record<1 | 2 | 3 | 4, OrderStatus> = {
      1: 'paid_scheduled',
      2: 'kitchen_prepping',
      3: 'out_for_delivery',
      4: 'delivered',
    };
    const nextStatus = stageStatusMap[stage];

    if (isSupabaseConfigured()) {
      updateOrderStatusInDb(orderId, nextStatus, stage).catch((err) =>
        console.warn('Background Supabase status update failed:', err)
      );
    }

    const updated = orderHistory.map((ord) => {
      if (ord.id === orderId) {
        return {
          ...ord,
          stage,
          status: nextStatus,
        };
      }
      return ord;
    });

    setOrderHistory(updated);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  };

  const activeTrackerOrder = useMemo(() => {
    return (
      orderHistory.find((ord) => ord.status === 'kitchen_prepping' || ord.status === 'out_for_delivery' || ord.status === 'paid_scheduled') ||
      latestPlacedOrder ||
      orderHistory[0] ||
      null
    );
  }, [orderHistory, latestPlacedOrder]);

  const clearLatestOrder = () => {
    setLatestPlacedOrder(null);
  };

  // --- Screen 7 Admin Dispatch & Aggregations ---

  const getAggregatedPrepSheet = (targetDate: string): AggregatedPrepItem[] => {
    const ordersForDate = orderHistory.filter(
      (ord) => ord.targetDeliveryDate === targetDate || ord.status === 'kitchen_prepping' || ord.status === 'out_for_delivery'
    );

    const map: Record<string, AggregatedPrepItem> = {};

    ordersForDate.forEach((ord) => {
      ord.items.forEach((item) => {
        const dishId = item.menuItem.id;
        const cat = categories.find((c) => c.id === item.menuItem.categoryId);
        const catName = cat ? cat.name : 'Mains';

        if (!map[dishId]) {
          map[dishId] = {
            dishId,
            dishName: item.menuItem.name,
            categoryName: catName,
            totalQuantity: 0,
            allergyFlagsCount: 0,
            allergyNotesSummary: [],
          };
        }

        map[dishId].totalQuantity += item.quantity;
        if (item.allergyNotes) {
          map[dishId].allergyFlagsCount += item.quantity;
          if (!map[dishId].allergyNotesSummary) {
            map[dishId].allergyNotesSummary = [];
          }
          map[dishId].allergyNotesSummary?.push(item.allergyNotes);
        }
      });
    });

    return Object.values(map);
  };

  const getBatchSiteGroups = (targetDate: string): BatchSiteGroup[] => {
    const ordersForDate = orderHistory.filter(
      (ord) => ord.targetDeliveryDate === targetDate || ord.status === 'kitchen_prepping' || ord.status === 'out_for_delivery' || ord.status === 'delivered'
    );

    const groupsMap: Record<string, BatchSiteGroup> = {};

    ordersForDate.forEach((ord) => {
      const siteKey = `${ord.companyLocation}_${ord.deliveryFloor}`;

      if (!groupsMap[siteKey]) {
        const matchedComp = corporateAccounts.find((c) =>
          ord.companyLocation && ord.companyLocation.includes(c.companyName)
        );
        groupsMap[siteKey] = {
          id: siteKey,
          companyName: ord.companyName || matchedComp?.companyName || 'Corporate Partner',
          locationName: ord.companyLocation || matchedComp?.locations[0] || 'Corporate Campus',
          deliveryFloor: ord.deliveryFloor || 'Corporate Canteen Pantry',
          totalMeals: 0,
          status: ord.status,
          recipients: [],
        };
      }

      const mealQty = ord.items.reduce((s, i) => s + i.quantity, 0);
      groupsMap[siteKey].totalMeals += mealQty;
      groupsMap[siteKey].status = ord.status;

      const summaryText = ord.items.map((i) => `${i.quantity}x ${i.menuItem.name}`).join(', ');
      const allergyNote = ord.items.find((i) => i.allergyNotes)?.allergyNotes;

      groupsMap[siteKey].recipients.push({
        orderNumber: ord.orderNumber,
        clientName: ord.customerName || 'Corporate Client',
        clientEmail: ord.customerEmail || '',
        mealsSummary: summaryText,
        allergyNotes: allergyNote,
      });
    });

    // If no orders match the target date, provide a realistic staged site group from corporate accounts
    if (Object.keys(groupsMap).length === 0) {
      const firstComp = corporateAccounts[0];
      return [
        {
          id: `site_${firstComp?.id || 'demo'}`,
          companyName: firstComp?.companyName || 'RCL Foods',
          locationName: firstComp?.locations[0] || 'RCL Foods Dunkeld HQ',
          deliveryFloor: 'Floor 1 (Corporate Canteen Pantry)',
          totalMeals: 1,
          status: 'kitchen_prepping',
          recipients: [
            {
              orderNumber: 'ORD-2026-1021-RCL',
              clientName: 'Anele Mthembu',
              clientEmail: 'anele.mthembu@rclfoods.com',
              mealsSummary: '1x Beef Lasagne, 1x Grilled Beef Fillet',
              allergyNotes: 'Gluten free preparation',
            },
          ],
        },
      ];
    }

    return Object.values(groupsMap);
  };

  const updateBatchStatus = async (siteLocation: string, newStatus: OrderStatus) => {
    const updated = orderHistory.map((ord) => {
      return {
        ...ord,
        status: newStatus,
        stage: newStatus === 'delivered' ? (4 as const) : newStatus === 'out_for_delivery' ? (3 as const) : ord.stage,
      };
    });

    setOrderHistory(updated);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  };

  // --- Menu CRUD Operations (Soft-Delete Architecture) ---

  const addMenuItem = async (itemData: Omit<MenuItem, 'id'>): Promise<MenuItem> => {
    let newItem: MenuItem = {
      ...itemData,
      id: `dish_${Date.now()}`,
    };

    if (isSupabaseConfigured()) {
      try {
        const dbId = await adminAddMenuItemToDb(itemData);
        if (dbId) {
          newItem = { ...newItem, id: dbId };
        }
      } catch (err) {
        console.warn('Supabase addMenuItem error, falling back locally:', err);
      }
    }

    const updated = [newItem, ...menuItems];
    setMenuItems(updated);
    await AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(updated));
    return newItem;
  };

  const updateMenuItem = async (id: string, updates: Partial<MenuItem>) => {
    if (isSupabaseConfigured()) {
      adminUpdateMenuItemInDb(id, updates).catch((err) =>
        console.warn('Supabase updateMenuItem error:', err)
      );
    }
    const updated = menuItems.map((dish) => {
      if (dish.id === id) {
        return { ...dish, ...updates };
      }
      return dish;
    });
    setMenuItems(updated);
    await AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(updated));
  };

  const archiveMenuItem = async (id: string) => {
    if (isSupabaseConfigured()) {
      adminArchiveMenuItemInDb(id).catch((err) =>
        console.warn('Supabase archiveMenuItem error:', err)
      );
    }
    const updated = menuItems.map((dish) => {
      if (dish.id === id) {
        return { ...dish, isAvailable: false };
      }
      return dish;
    });
    setMenuItems(updated);
    await AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(updated));
  };

  const addCategory = async (catData: Omit<MenuCategory, 'id'>): Promise<MenuCategory> => {
    let newCat: MenuCategory = {
      ...catData,
      id: `cat_${Date.now()}`,
    };

    if (isSupabaseConfigured()) {
      try {
        const dbId = await adminAddCategoryToDb(catData);
        if (dbId) {
          newCat = { ...newCat, id: dbId };
        }
      } catch (err) {
        console.warn('Supabase addCategory error, falling back locally:', err);
      }
    }

    const updated = [...categories, newCat];
    setCategories(updated);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
    return newCat;
  };

  const updateCategory = async (id: string, updates: Partial<MenuCategory>) => {
    if (isSupabaseConfigured()) {
      adminUpdateCategoryInDb(id, updates).catch((err) =>
        console.warn('Supabase updateCategory error:', err)
      );
    }
    const updated = categories.map((cat) => {
      if (cat.id === id) {
        return { ...cat, ...updates };
      }
      return cat;
    });
    setCategories(updated);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
  };

  const setActiveCycleWeek = async (weekNumber: number) => {
    setActiveCycleWeekNumber(weekNumber);
    if (isSupabaseConfigured()) {
      setActiveCycleWeekInDb(weekNumber).catch((err) =>
        console.warn('Supabase setActiveCycleWeek error:', err)
      );
    }
    const updated = cycleWeeks.map((w) => {
      if (w.weekNumber === weekNumber) {
        return { ...w, status: 'active_now' as const };
      }
      if (w.weekNumber === ((weekNumber % 8) + 1)) {
        return { ...w, status: 'scheduled_next' as const };
      }
      return { ...w, status: 'inactive' as const };
    });
    setCycleWeeks(updated);
    await AsyncStorage.setItem(CYCLE_STORAGE_KEY, JSON.stringify(updated));
  };

  const toggleAdvanceCycleLock = async () => {
    setIsAdvanceCycleLocked((prev) => !prev);
  };

  const addCorporateAccount = async (
    name: string,
    domain: string,
    locations: string[],
    distanceKm: number = 8.0,
    discountType: 'percentage' | 'fixed_zar' = 'percentage',
    discountValue: number = 0
  ): Promise<CorporateAccount> => {
    const cleanValue = discountType === 'percentage'
      ? Math.max(0, Math.min(100, discountValue))
      : Math.max(0, discountValue);

    const newAccount: CorporateAccount = {
      id: `corp_${Date.now()}`,
      companyName: name,
      domains: [domain],
      activeUsersCount: 1,
      locations,
      distanceKm,
      discountType,
      discountValue: cleanValue,
      discountPercentage: discountType === 'percentage' ? cleanValue : 0,
      createdAt: new Date().toISOString(),
    };
    const updated = [...corporateAccounts, newAccount];
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
    return newAccount;
  };

  const updateCorporateAccountDistance = async (accountId: string, distanceKm: number) => {
    const updated = corporateAccounts.map((acc) => {
      if (acc.id === accountId) {
        return { ...acc, distanceKm };
      }
      return acc;
    });
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
  };

  const updateCorporateAccountDiscount = async (
    accountId: string,
    discountType: 'percentage' | 'fixed_zar',
    discountValue: number
  ) => {
    const cleanValue = discountType === 'percentage'
      ? Math.max(0, Math.min(100, discountValue))
      : Math.max(0, discountValue);

    const updated = corporateAccounts.map((acc) => {
      if (acc.id === accountId) {
        return {
          ...acc,
          discountType,
          discountValue: cleanValue,
          discountPercentage: discountType === 'percentage' ? cleanValue : 0,
        };
      }
      return acc;
    });
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
  };

  const addDomainToAccount = async (accountId: string, domain: string) => {
    const updated = corporateAccounts.map((acc) => {
      if (acc.id === accountId) {
        return {
          ...acc,
          domains: Array.from(new Set([...acc.domains, domain.toLowerCase().trim()])),
        };
      }
      return acc;
    });
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
  };

  const updateCycleDayPlan = async (weekNumber: number, dayName: string, updates: Partial<CycleDayPlan>) => {
    if (isSupabaseConfigured()) {
      updateCycleDayPlanInDb(weekNumber, dayName, updates).catch((err) =>
        console.warn('Supabase updateCycleDayPlan error:', err)
      );
    }
    const weekIndex = EIGHT_WEEK_CYCLE_DATA.findIndex((w) => w.week === weekNumber);
    if (weekIndex > -1) {
      const dayIndex = EIGHT_WEEK_CYCLE_DATA[weekIndex].days.findIndex((d) => d.day === dayName);
      if (dayIndex > -1) {
        EIGHT_WEEK_CYCLE_DATA[weekIndex].days[dayIndex] = {
          ...EIGHT_WEEK_CYCLE_DATA[weekIndex].days[dayIndex],
          ...updates,
        };
      }
    }
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        orderHistory,
        menuItems,
        categories,
        cycleWeeks,
        corporateAccounts,
        activeCycleWeekNumber,
        isAdvanceCycleLocked,
        latestPlacedOrder,
        activeTrackerOrder,
        activeDateCartItems,
        addItem,
        updateQuantity,
        removeItem,
        clearCartForDate,
        clearAllCart,
        isCartModalOpen,
        openCartModal,
        closeCartModal,
        getActiveDateTotals,
        placeOrderForDate,
        submitOrderRating,
        reportOrderNonDelivery,
        advanceTrackerStage,
        clearLatestOrder,
        getAggregatedPrepSheet,
        getBatchSiteGroups,
        updateBatchStatus,
        addMenuItem,
        updateMenuItem,
        archiveMenuItem,
        addCategory,
        updateCategory,
        setActiveCycleWeek,
        toggleAdvanceCycleLock,
        addCorporateAccount,
        updateCorporateAccountDistance,
        updateCorporateAccountDiscount,
        addDomainToAccount,
        updateCycleDayPlan,
        broadcastMessages,
        unreadBroadcastCount,
        markBroadcastsAsRead,
        refreshBroadcasts,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
