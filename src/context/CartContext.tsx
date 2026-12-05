import React, { createContext, useCallback, useContext, useState, useEffect, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CartItem,
  MenuItem,
  MenuCategory,
  OrderHistoryItem,
  OrderStatus,
  CorporateAccount,
  AggregatedPrepItem,
  BatchSiteGroup,
  MenuAddOn,
  BroadcastNotification,
  PersonalDiscount,
  SelectedOption,
} from '../types';
import { getDeliveryFeeForDistance } from '../data/mockData';
import { useAuth } from './AuthContext';
import { resetSelectedDeliveryDate } from '../hooks/useDeliveryCalendar';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import {
  fetchCategoriesFromDb,
  fetchMenuItemsFromDb,
  fetchUserOrdersFromDb,
  fetchAllOrdersFromDb,
  fetchCorporateAccountsFromDb,
  updateOrderStatusInDb,
  updateBatchOrderStatusesInDb,
  submitOrderRatingInDb,
  reportOrderDisputeInDb,
  adminAddMenuItemToDb,
  adminUpdateMenuItemInDb,
  adminArchiveMenuItemInDb,
  adminAddCategoryToDb,
  adminUpdateCategoryInDb,
  fetchBroadcastMessagesFromDb,
  adminAddCompanyToDb,
  adminUpdateCompanyInDb,
  adminAddDomainToCompanyInDb,
  fetchContactEmailsFromDb,
  fetchMyPersonalDiscountFromDb,
  fetchSavedCartFromDb,
  saveCartToDb,
  fetchPublicHolidayEntriesFromDb,
} from '../services/supabaseDataService';
import { setLivePublicHolidays } from '../data/holidays';
import { computeMealDiscounts, shortDiscount } from '../utils/mealDiscounts';
import { optionsKey, optionsPrice } from '../utils/menuOptions';
import { setContactEmails } from '../services/contactEmails';
import { generateWeekdayOptions } from '../utils/sastTime';
import { cartStorageKey, cartUnsyncedKey, chooseCartSource, restoreSavedCart, serializeCart } from '../utils/savedCart';
import { prefetchRemoteImages } from '../components/RemoteImage';

const ORDER_HISTORY_STORAGE_KEY = '@kitchen_co_order_history_v3';
const MENU_ITEMS_STORAGE_KEY = '@kitchen_co_menu_items_v3';
const CATEGORIES_STORAGE_KEY = '@kitchen_co_categories_v3';
const CORPORATE_STORAGE_KEY = '@kitchen_co_corporate_accounts_v3';
/** Before 2 Dec one list served everyone who signed in on the device. */
const LEGACY_READ_BROADCASTS_KEY = '@kitchen_co_read_broadcasts_v3';
const readBroadcastsKey = (userId?: string) => `@kitchen_co_read_broadcasts_v4:${userId || 'signed-out'}`;

/** Messages this person has already seen on this device. Starts from the old shared list once. */
async function loadReadBroadcastIds(userId?: string): Promise<string[]> {
  const raw =
    (await AsyncStorage.getItem(readBroadcastsKey(userId))) ?? (await AsyncStorage.getItem(LEGACY_READ_BROADCASTS_KEY));
  const parsed = raw ? JSON.parse(raw) : [];
  return Array.isArray(parsed) ? parsed : [];
}

interface CartContextType {
  cartItems: CartItem[];
  orderHistory: OrderHistoryItem[];
  menuItems: MenuItem[];
  categories: MenuCategory[];
  corporateAccounts: CorporateAccount[];
  latestPlacedOrder: OrderHistoryItem | null;
  activeTrackerOrder: OrderHistoryItem | null;
  activeDateCartItems: (deliveryDate: string) => CartItem[];
  addItem: (
    menuItem: MenuItem,
    quantity: number,
    allergyNotes?: string,
    deliveryDate?: string,
    size?: 'standard' | 'large',
    selectedAddOns?: MenuAddOn[],
    selectedOptions?: SelectedOption[]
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
    /** Everything off the meals: company discount + meal subsidy + personal discount. */
    discountZar: number;
    companyDiscountZar: number;
    mealSubsidyZar: number;
    personalDiscountZar: number;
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
  getCartTotals: () => {
    itemCount: number;
    deliveryDates: string[];
    subtotalZar: number;
    discountZar: number;
    companyDiscountZar: number;
    mealSubsidyZar: number;
    personalDiscountZar: number;
    deliveryFee: number;
    totalZar: number;
  };
  /** The signed-in person's own discount (on top of their company's), or null. */
  personalDiscount: PersonalDiscount | null;
  /**
   * Staff only: the company being previewed in Customer View ("Simulate Company"). A preview
   * on this device only: it never changes the staff member's own profile, which stays at
   * Your Kitchen Co's address.
   */
  previewCompanyId: string | null;
  setPreviewCompanyId: (companyId: string | null) => void;
  completePaidCheckout: () => Promise<OrderHistoryItem | null>;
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
  addCorporateAccount: (
    name: string,
    domain: string,
    locations: string[],
    distanceKm?: number,
    discountType?: 'percentage' | 'fixed_zar',
    discountValue?: number,
    billingEmail?: string,
    deliveryFeeMode?: 'free' | 'flat' | 'distance',
    flatFeeAmount?: number
  ) => Promise<CorporateAccount>;
  updateCorporateAccountDistance: (accountId: string, distanceKm: number) => Promise<void>;
  updateCorporateAccountDiscount: (
    accountId: string,
    discountType: 'percentage' | 'fixed_zar',
    discountValue: number
  ) => Promise<void>;
  updateCorporateAccountDetails: (
    accountId: string,
    updates: Partial<CorporateAccount>
  ) => Promise<void>;
  addDomainToAccount: (accountId: string, domain: string) => Promise<void>;
  broadcastMessages: BroadcastNotification[];
  unreadBroadcastCount: number;
  /** Messages already seen in Kitchen Messages on this device. */
  readBroadcastIds: string[];
  markBroadcastsAsRead: () => Promise<void>;
  refreshBroadcasts: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  ensureCorporateAccountsLoaded: (force?: boolean) => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderHistoryItem[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [corporateAccounts, setCorporateAccounts] = useState<CorporateAccount[]>([]);
  const [latestPlacedOrder, setLatestPlacedOrder] = useState<OrderHistoryItem | null>(null);
  const [isCartModalOpen, setIsCartModalOpen] = useState<boolean>(false);
  const [broadcastMessages, setBroadcastMessages] = useState<BroadcastNotification[]>([]);
  const [unreadBroadcastCount, setUnreadBroadcastCount] = useState<number>(0);
  const [readBroadcastIds, setReadBroadcastIds] = useState<string[]>([]);
  const [personalDiscount, setPersonalDiscount] = useState<PersonalDiscount | null>(null);
  const [previewCompanyId, setPreviewCompanyId] = useState<string | null>(null);
  const isStaffAccount = currentUser?.role === 'admin' || currentUser?.role === 'chef';
  // A preview belongs to one signed-in staff member and never outlives their session.
  useEffect(() => {
    setPreviewCompanyId(null);
  }, [currentUser?.id]);

  // The person's own discount. Reloaded on sign-in and whenever an admin changes it.
  const personalDiscountUserId = currentUser?.id ?? null;
  const reloadPersonalDiscount = useCallback(async () => {
    if (!personalDiscountUserId) {
      setPersonalDiscount(null);
      return;
    }
    const found = await fetchMyPersonalDiscountFromDb(personalDiscountUserId);
    setPersonalDiscount(found);
  }, [personalDiscountUserId]);
  useEffect(() => {
    setPersonalDiscount(null);
    reloadPersonalDiscount();
  }, [reloadPersonalDiscount]);

  // The cart and the chosen delivery day belong to the signed-in person. On sign-out the
  // screen empties, and another person on the same device never sees it. Each person's unpaid
  // cart is saved on the device under their own id, so it is there again when they return,
  // whether they closed the app or signed out and back in. Since v28 it is also saved on the
  // server (saved_carts), so it follows them to another phone or browser; chooseCartSource
  // decides which copy is the newest.
  const cartOwnerId = currentUser?.id ?? null;
  const previousCartOwnerId = useRef<string | null | undefined>(undefined);
  // Whose saved cart has finished loading. Nothing is written back until then, so an empty
  // cart on start-up can never overwrite the saved one.
  const cartLoadedFor = useRef<string | null>(null);
  // True when the copy just restored should be sent to the server (see chooseCartSource).
  const pushCartOnLoad = useRef<boolean>(false);
  const isFirstCartWrite = useRef<boolean>(true);
  useEffect(() => {
    const isFirstRun = previousCartOwnerId.current === undefined;
    if (previousCartOwnerId.current === cartOwnerId) return;
    previousCartOwnerId.current = cartOwnerId;
    cartLoadedFor.current = null;
    if (!isFirstRun) {
      setCartItems([]);
      setIsCartModalOpen(false);
      resetSelectedDeliveryDate();
    }
    if (!cartOwnerId) return;

    let alive = true;
    (async () => {
      let restored: CartItem[] = [];
      try {
        const [deviceCart, unsynced, serverCart, savedMenu] = await Promise.all([
          AsyncStorage.getItem(cartStorageKey(cartOwnerId)),
          AsyncStorage.getItem(cartUnsyncedKey(cartOwnerId)),
          fetchSavedCartFromDb(cartOwnerId),
          AsyncStorage.getItem(MENU_ITEMS_STORAGE_KEY),
        ]);
        const source = chooseCartSource(deviceCart, unsynced === '1', serverCart);
        const savedCart = source.raw;
        pushCartOnLoad.current = source.pushToServer;
        let knownMenu: MenuItem[] = [];
        try {
          const parsedMenu = savedMenu ? JSON.parse(savedMenu) : [];
          if (Array.isArray(parsedMenu)) knownMenu = parsedMenu;
        } catch {
          knownMenu = [];
        }
        restored = restoreSavedCart(savedCart, {
          openDates: generateWeekdayOptions()
            .filter((d) => d.isAvailable && !d.isLocked)
            .map((d) => d.dateString),
          menuItems: knownMenu,
        });
      } catch (e) {
        console.warn('Error restoring the saved cart:', e);
      }
      if (!alive) return;
      // Anything added while the saved cart was loading is kept alongside it.
      setCartItems((current) => [...restored.filter((r) => !current.some((c) => c.id === r.id)), ...current]);
      cartLoadedFor.current = cartOwnerId;
      isFirstCartWrite.current = true;
    })();
    return () => {
      alive = false;
    };
  }, [cartOwnerId]);

  // Category pictures are fetched as soon as the menu is known and kept on the device, so
  // they are already there when the menu, a dish or an order is opened.
  const categoryImageKey = categories.map((c) => c.heroImage).join('|');
  useEffect(() => {
    if (!cartOwnerId) return;
    prefetchRemoteImages(categories.map((c) => c.heroImage), 'banner');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryImageKey, cartOwnerId]);

  useEffect(() => {
    if (!cartOwnerId || cartLoadedFor.current !== cartOwnerId) return;
    const key = cartStorageKey(cartOwnerId);
    const serialized = serializeCart(cartItems);
    const write = cartItems.length > 0 ? AsyncStorage.setItem(key, serialized) : AsyncStorage.removeItem(key);
    write.catch(() => {});

    // The first write after loading only repeats what was just restored; it is sent to the
    // server only when the device's copy won (chooseCartSource). After that, every change is.
    const firstWrite = isFirstCartWrite.current;
    isFirstCartWrite.current = false;
    if (firstWrite && !pushCartOnLoad.current) return;
    pushCartOnLoad.current = false;

    // Rapid changes (tapping + several times) are sent once, shortly after the last one.
    // Marked unsynced first and cleared only once the server has it, so a change made just
    // before signing out or closing the app (timer cancelled) still wins next time.
    const owner = cartOwnerId;
    const marker = cartUnsyncedKey(owner);
    AsyncStorage.setItem(marker, '1').catch(() => {});
    const timer = setTimeout(async () => {
      if (await saveCartToDb(owner, JSON.parse(serialized))) {
        AsyncStorage.removeItem(marker).catch(() => {});
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [cartItems, cartOwnerId]);

  const ensureCorporateAccountsLoaded = async (force = false) => {
    if ((corporateAccounts.length > 0 && !force) || !isSupabaseConfigured()) return;
    try {
      const dbCorps = await fetchCorporateAccountsFromDb();
      if (dbCorps.length > 0) {
        setCorporateAccounts(dbCorps);
        await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(dbCorps));
      }
    } catch (e) {
      console.warn('Error loading corporate accounts:', e);
    }
  };

  // Restore stored session & menu states on mount, then hydrate strictly from live Supabase tables ONCE authenticated
  useEffect(() => {
    const loadPersistedData = async () => {
      try {
        // Fast parallel read from local cache so UI paints immediately
        const [storedMenu, storedCats, storedCorporate] = await Promise.all([
          AsyncStorage.getItem(MENU_ITEMS_STORAGE_KEY),
          AsyncStorage.getItem(CATEGORIES_STORAGE_KEY),
          AsyncStorage.getItem(CORPORATE_STORAGE_KEY),
        ]);

        if (storedMenu) {
          const parsed = JSON.parse(storedMenu);
          if (Array.isArray(parsed) && parsed.length > 0) setMenuItems(parsed);
        }
        if (storedCats) {
          const parsed = JSON.parse(storedCats);
          if (Array.isArray(parsed) && parsed.length > 0) setCategories(parsed);
        }
        if (storedCorporate) {
          const parsed = JSON.parse(storedCorporate);
          if (Array.isArray(parsed) && parsed.length > 0) setCorporateAccounts(parsed);
        }

        // Security & Performance: Do NOT fire unauthenticated DB queries on the Sign-In screen
        if (!currentUser?.id) {
          setOrderHistory([]);
          return;
        }

        // Live Supabase Hydration (Single Parallel Wave — Real-Time DB Overrides Local Cache)
        if (isSupabaseConfigured()) {
          const ordersPromise =
            currentUser.role === 'admin' || currentUser.role === 'chef'
              ? fetchAllOrdersFromDb()
              : fetchUserOrdersFromDb(currentUser.id);

          const [dbCats, dbItems, dbCorps, dbOrders] = await Promise.all([
            fetchCategoriesFromDb(),
            fetchMenuItemsFromDb(),
            fetchCorporateAccountsFromDb(),
            ordersPromise,
            refreshBroadcasts(),
            fetchContactEmailsFromDb().then(setContactEmails),
            fetchPublicHolidayEntriesFromDb().then((entries) => {
              if (entries.length > 0) setLivePublicHolidays(entries);
            }),
          ]);

          if (dbCats.length > 0) {
            setCategories(dbCats);
            AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(dbCats)).catch(() => {});
          }
          if (dbItems.length > 0) {
            setMenuItems(dbItems);
            AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(dbItems)).catch(() => {});
          }
          if (dbCorps.length > 0) {
            setCorporateAccounts(dbCorps);
            AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(dbCorps)).catch(() => {});
          }

          setOrderHistory(dbOrders);
          AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(dbOrders)).catch(() => {});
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
      // The database already returns only a customer's own messages. Staff can read every
      // message, so their customer-view inbox keeps messages to all customers and those for
      // the company they are previewing; personal messages stay in Admin > Notifications.
      const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'chef';
      const previewName = (corporateAccounts.find((c) => c.id === previewCompanyId)?.companyName || '').trim().toLowerCase();
      const relevant = isStaff
        ? allMsgs.filter(
            (msg) =>
              msg.channel === 'kitchenco' ||
              (msg.channel === 'company' && !!previewName && msg.targetAudience.trim().toLowerCase() === previewName)
          )
        : allMsgs;
      setBroadcastMessages(relevant);

      const readIds = await loadReadBroadcastIds(currentUser?.id);
      setReadBroadcastIds(readIds);
      const unread = relevant.filter((m) => !readIds.includes(m.id)).length;
      setUnreadBroadcastCount(unread);
    } catch (e) {
      console.warn('Error refreshing broadcasts:', e);
    }
  };

  // Previewing another company shows that company's messages straight away.
  useEffect(() => {
    if (isStaffAccount && currentUser?.id) refreshBroadcasts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewCompanyId]);

  // Adds to what was read before, never replaces it: a staff preview or a short list must not
  // turn earlier messages back into new ones.
  const markBroadcastsAsRead = async () => {
    try {
      const stored = await loadReadBroadcastIds(currentUser?.id);
      const allIds = Array.from(new Set([...stored, ...broadcastMessages.map((m) => m.id)]));
      await AsyncStorage.setItem(readBroadcastsKey(currentUser?.id), JSON.stringify(allIds));
      setReadBroadcastIds(allIds);
      setUnreadBroadcastCount(0);
    } catch (e) {
      console.warn('Error marking broadcasts as read:', e);
    }
  };

  const refreshBroadcastsRef = useRef(refreshBroadcasts);
  refreshBroadcastsRef.current = refreshBroadcasts;

  const refreshOrders = useCallback(async () => {
    if (!isSupabaseConfigured() || !currentUser?.id) return;
    try {
      const dbOrders =
        currentUser.role === 'admin' || currentUser.role === 'chef'
          ? await fetchAllOrdersFromDb()
          : await fetchUserOrdersFromDb(currentUser.id);
      setOrderHistory(dbOrders);
      AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(dbOrders)).catch(() => {});
    } catch (e) {
      console.warn('Error refreshing orders:', e);
    }
  }, [currentUser?.id, currentUser?.role]);

  // Real-Time Supabase Multiplexed WebSocket Subscription (ONLY active after user signs in)
  useEffect(() => {
    if (!isSupabaseConfigured() || !currentUser?.id) return;

    const isStaff = currentUser.role === 'admin' || currentUser.role === 'chef';
    const ordersFilter = isStaff
      ? { event: '*' as const, schema: 'public', table: 'orders' }
      : { event: '*' as const, schema: 'public', table: 'orders', filter: `user_id=eq.${currentUser.id}` };

    const liveSyncChannel = supabase
      .channel(`realtime:kitchenco_sync_${currentUser.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        async () => {
          const freshItems = await fetchMenuItemsFromDb();
          if (freshItems.length > 0) setMenuItems(freshItems);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_categories' },
        async () => {
          const freshCats = await fetchCategoriesFromDb();
          if (freshCats.length > 0) setCategories(freshCats);
        }
      )
      .on('postgres_changes', ordersFilter, async () => {
        const dbOrders = isStaff
          ? await fetchAllOrdersFromDb()
          : await fetchUserOrdersFromDb(currentUser.id);
        setOrderHistory(dbOrders);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'companies' },
        async () => {
          const freshCorps = await fetchCorporateAccountsFromDb();
          if (freshCorps.length > 0) setCorporateAccounts(freshCorps);
        }
      )
      // Sites and floors an admin changes reach customers' pickers straight away (v29).
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_locations' }, async () => {
        const freshCorps = await fetchCorporateAccountsFromDb();
        if (freshCorps.length > 0) setCorporateAccounts(freshCorps);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dropoff_floors' }, async () => {
        const freshCorps = await fetchCorporateAccountsFromDb();
        if (freshCorps.length > 0) setCorporateAccounts(freshCorps);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'broadcast_messages' },
        async () => {
          await refreshBroadcastsRef.current();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'personal_discounts', filter: `user_id=eq.${currentUser.id}` },
        async () => {
          await reloadPersonalDiscount();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(liveSyncChannel);
    };
  }, [currentUser?.id, currentUser?.role, reloadPersonalDiscount]);

  const activeDateCartItems = (deliveryDate: string): CartItem[] => {
    return cartItems.filter((item) => item.targetDeliveryDate === deliveryDate);
  };

  const addItem = (
    menuItem: MenuItem,
    quantity: number,
    allergyNotes?: string,
    deliveryDate?: string,
    size: 'standard' | 'large' = 'standard',
    selectedAddOns: MenuAddOn[] = [],
    selectedOptions: SelectedOption[] = []
  ) => {
    if (quantity <= 0 || !deliveryDate) return;

    const basePrice = (size === 'large' && menuItem.prices?.large)
      ? menuItem.prices.large
      : (menuItem.prices?.standard || menuItem.price);
    const addOnsTotal = (selectedAddOns || []).reduce((sum, a) => sum + a.price, 0);
    // Choices such as the bread are part of the price and of what makes a line distinct.
    const unitPrice = basePrice + addOnsTotal + optionsPrice(selectedOptions);

    const addOnsKey = (selectedAddOns || []).map((a) => a.name).sort().join('|');
    const choicesKey = optionsKey(selectedOptions);

    setCartItems((prevItems) => {
      const existingIndex = prevItems.findIndex(
        (item) =>
          item.menuItem.id === menuItem.id &&
          item.targetDeliveryDate === deliveryDate &&
          (item.size || 'standard') === size &&
          ((item.selectedAddOns || []).map((a) => a.name).sort().join('|') === addOnsKey) &&
          optionsKey(item.selectedOptions) === choicesKey &&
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
        selectedOptions: selectedOptions.length > 0 ? selectedOptions : undefined,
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

    // Calculate delivery fee based on corporate partner deliveryFeeMode ('free' | 'flat' | 'distance')
    // Customers can only read their own company. Staff can read all of them, so for staff
    // only the company they are previewing counts, never the first in the list.
    const userCompany = isStaffAccount
      ? corporateAccounts.find((c) => c.id === previewCompanyId)
      : corporateAccounts.find(
          (c) => c.id === currentUser?.companyId || c.companyName === currentUser?.companyName || c.domains.includes(currentUser?.email?.split('@')[1] || '')
        ) || corporateAccounts[0];
    const distanceKm = userCompany?.distanceKm !== undefined ? userCompany.distanceKm : 8.0;
    let deliveryFee = 0.0;
    if (itemCount > 0) {
      if (userCompany?.deliveryFeeMode === 'free') {
        deliveryFee = 0.0;
      } else if (userCompany?.deliveryFeeMode === 'flat') {
        deliveryFee = userCompany.flatFeeAmount !== undefined ? userCompany.flatFeeAmount : 20.0;
      } else {
        deliveryFee = getDeliveryFeeForDistance(distanceKm);
      }
    }

    // Company discount, company meal subsidy and the person's own discount, exactly as
    // checkout works them out (utils/mealDiscounts.ts mirrors migration v23).
    const discountType = userCompany?.discountType || 'percentage';
    const discountValue = userCompany?.discountValue !== undefined
      ? userCompany.discountValue
      : (userCompany?.discountPercentage || 0);
    const meal = computeMealDiscounts(subtotalZar, userCompany, personalDiscount);
    const discountZar = meal.totalDiscountZar;

    const discountedSubtotalZar = meal.mealsAfterDiscountsZar;
    const totalZar = Math.round((discountedSubtotalZar + deliveryFee) * 100) / 100;
    const vatAmount = 0.0; // Prices include VAT (15%); nothing is added on top. See config/business.ts

    const discountParts = [
      meal.companyDiscountZar > 0 ? `${shortDiscount(discountType, discountValue)} company discount` : '',
      meal.mealSubsidyZar > 0 ? 'company meal subsidy' : '',
      meal.personalDiscountZar > 0 && personalDiscount
        ? `${shortDiscount(personalDiscount.discountType, personalDiscount.discountValue)} personal discount`
        : '',
    ].filter(Boolean);
    const discountLabel = `-R ${discountZar.toFixed(2)}${discountParts.length ? ` (${discountParts.join(' + ')})` : ''}`;

    return {
      itemCount,
      subtotalZar,
      discountType,
      discountValue,
      discountPercentage: discountType === 'percentage' ? discountValue : 0,
      discountZar,
      companyDiscountZar: meal.companyDiscountZar,
      mealSubsidyZar: meal.mealSubsidyZar,
      personalDiscountZar: meal.personalDiscountZar,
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

  // The whole cart, every delivery day. Each day is its own order with its own delivery fee
  // and discount, the same way the server prices checkout.
  const getCartTotals = () => {
    const deliveryDates = Array.from(new Set(cartItems.map((item) => item.targetDeliveryDate))).sort();
    return deliveryDates.reduce(
      (acc, date) => {
        const day = getActiveDateTotals(date);
        acc.itemCount += day.itemCount;
        acc.subtotalZar += day.subtotalZar;
        acc.discountZar += day.discountZar;
        acc.companyDiscountZar += day.companyDiscountZar;
        acc.mealSubsidyZar += day.mealSubsidyZar;
        acc.personalDiscountZar += day.personalDiscountZar;
        acc.deliveryFee += day.deliveryFee;
        acc.totalZar += day.totalZar;
        return acc;
      },
      {
        itemCount: 0,
        deliveryDates,
        subtotalZar: 0,
        discountZar: 0,
        companyDiscountZar: 0,
        mealSubsidyZar: 0,
        personalDiscountZar: 0,
        deliveryFee: 0,
        totalZar: 0,
      }
    );
  };

  // Orders are created and marked paid on the server. Once PayFast has
  // confirmed payment, this only reloads them and empties the cart.
  const completePaidCheckout = async (): Promise<OrderHistoryItem | null> => {
    if (!currentUser?.id) return null;
    const dbOrders = await fetchUserOrdersFromDb(currentUser.id);
    const latest = dbOrders[0] || null;
    setOrderHistory(dbOrders);
    setLatestPlacedOrder(latest);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(dbOrders));
    clearAllCart();
    return latest;
  };

  const submitOrderRating = async (orderId: string, rating: number, feedback?: string) => {
    // Saved on the server first; the app only shows a rating the database accepted.
    if (!isSupabaseConfigured() || !(await submitOrderRatingInDb(orderId, rating, feedback))) {
      throw new Error('Your rating could not be saved. Please try again.');
    }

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
    const resolvedReason = reason || 'Meal not present in designated floor pantry cooler';

    if (isSupabaseConfigured()) {
      reportOrderDisputeInDb(orderId, resolvedReason, ticketRef).catch((err) =>
        console.warn('Supabase reportOrderDispute error:', err)
      );
    }

    const updated = orderHistory.map((ord) => {
      if (ord.id === orderId) {
        return {
          ...ord,
          status: 'unfulfilled' as OrderStatus,
          dispute: {
            reportedAt: new Date().toISOString(),
            reason: resolvedReason,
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

    return Object.values(groupsMap);
  };

  const updateBatchStatus = async (siteLocation: string, newStatus: OrderStatus) => {
    const matchingOrderIds: string[] = [];
    const targetStage: 1 | 2 | 3 | 4 =
      newStatus === 'delivered' ? 4 : newStatus === 'out_for_delivery' ? 3 : 2;

    const updated = orderHistory.map((ord) => {
      const ordSite = `${ord.companyLocation}_${ord.deliveryFloor}`;
      if (!siteLocation || ordSite === siteLocation || ord.companyLocation === siteLocation || siteLocation.startsWith('site_')) {
        matchingOrderIds.push(ord.id);
        return {
          ...ord,
          status: newStatus,
          stage: targetStage,
        };
      }
      return ord;
    });

    setOrderHistory(updated);
    await AsyncStorage.setItem(ORDER_HISTORY_STORAGE_KEY, JSON.stringify(updated));

    if (isSupabaseConfigured() && matchingOrderIds.length > 0) {
      updateBatchOrderStatusesInDb(matchingOrderIds, newStatus, targetStage).catch((err) =>
        console.warn('Supabase updateBatchStatus error:', err)
      );
    }
  };

const mustSave = async (saving: Promise<boolean>, what: string) => {
    if (isSupabaseConfigured() && !(await saving)) {
      throw new Error(`${what} could not be saved. Please try again.`);
    }
  };

  // --- Menu CRUD Operations (Soft-Delete Architecture) ---

  const addMenuItem = async (itemData: Omit<MenuItem, 'id'>): Promise<MenuItem> => {
    let newItem: MenuItem = {
      ...itemData,
      id: `dish_${Date.now()}`,
    };

    if (isSupabaseConfigured()) {
      const dbId = await adminAddMenuItemToDb(itemData);
      if (!dbId) throw new Error('The dish could not be saved. Please try again.');
      newItem = { ...newItem, id: dbId };
    }

    const updated = [newItem, ...menuItems];
    setMenuItems(updated);
    await AsyncStorage.setItem(MENU_ITEMS_STORAGE_KEY, JSON.stringify(updated));
    return newItem;
  };

  const updateMenuItem = async (id: string, updates: Partial<MenuItem>) => {
    await mustSave(adminUpdateMenuItemInDb(id, updates), 'The dish');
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
    await mustSave(adminArchiveMenuItemInDb(id), 'The dish');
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
      const dbId = await adminAddCategoryToDb(catData);
      if (!dbId) throw new Error('The category could not be saved. Please try again.');
      newCat = { ...newCat, id: dbId };
    }

    const updated = [...categories, newCat];
    setCategories(updated);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
    return newCat;
  };

  const updateCategory = async (id: string, updates: Partial<MenuCategory>) => {
    await mustSave(adminUpdateCategoryInDb(id, updates), 'The category');
    const updated = categories.map((cat) => {
      if (cat.id === id) {
        return { ...cat, ...updates };
      }
      return cat;
    });
    setCategories(updated);
    await AsyncStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(updated));
  };

  const addCorporateAccount = async (
    name: string,
    domain: string,
    locations: string[],
    distanceKm: number = 8.0,
    discountType: 'percentage' | 'fixed_zar' = 'percentage',
    discountValue: number = 0,
    billingEmail?: string,
    deliveryFeeMode: 'free' | 'flat' | 'distance' = 'distance',
    flatFeeAmount: number = 20.0
  ): Promise<CorporateAccount> => {
    const cleanValue = discountType === 'percentage'
      ? Math.max(0, Math.min(100, discountValue))
      : Math.max(0, discountValue);

    const cleanLocations = locations.map((l) => l.trim()).filter(Boolean);
    const resolvedLocations = cleanLocations.length > 0 ? cleanLocations : ['Head Office Reception'];

    let dbId: string | null = null;
    if (isSupabaseConfigured()) {
      dbId = await adminAddCompanyToDb(
        name,
        domain,
        resolvedLocations,
        distanceKm,
        discountType,
        cleanValue,
        billingEmail,
        deliveryFeeMode,
        flatFeeAmount
      );
      if (!dbId) throw new Error('The company could not be saved. Please try again.');
    }

    const newAccount: CorporateAccount = {
      id: dbId || `corp_${Date.now()}`,
      companyName: name,
      domains: domain ? [domain] : [],
      activeUsersCount: 0,
      locations: resolvedLocations,
      distanceKm,
      discountType,
      discountValue: cleanValue,
      discountPercentage: discountType === 'percentage' ? cleanValue : 0,
      billingEmail: billingEmail || `accounts@${domain}`,
      mealSubsidyAmount: 0,
      deliveryFeeMode,
      flatFeeAmount,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...corporateAccounts, newAccount];
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
    return newAccount;
  };

  const updateCorporateAccountDetails = async (
    accountId: string,
    updates: Partial<CorporateAccount>
  ) => {
    await mustSave(
      adminUpdateCompanyInDb(accountId, {
        distanceKm: updates.distanceKm,
        discountType: updates.discountType,
        discountValue: updates.discountValue,
        isActive: updates.isActive,
        billingEmail: updates.billingEmail,
        mealSubsidyAmount: updates.mealSubsidyAmount,
        deliveryFeeMode: updates.deliveryFeeMode,
        flatFeeAmount: updates.flatFeeAmount,
      }),
      'The company'
    );

    const updated = corporateAccounts.map((acc) => {
      if (acc.id === accountId) {
        return {
          ...acc,
          ...updates,
        };
      }
      return acc;
    });
    setCorporateAccounts(updated);
    await AsyncStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(updated));
  };

  const updateCorporateAccountDistance = async (accountId: string, distanceKm: number) => {
    await mustSave(adminUpdateCompanyInDb(accountId, { distanceKm }), 'The company');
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

    await mustSave(adminUpdateCompanyInDb(accountId, { discountType, discountValue: cleanValue }), 'The discount');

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
    await mustSave(adminAddDomainToCompanyInDb(accountId, domain), 'The domain');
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

  return (
    <CartContext.Provider
      value={{
        cartItems,
        orderHistory,
        menuItems,
        categories,
        corporateAccounts,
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
        getCartTotals,
        personalDiscount,
        previewCompanyId,
        setPreviewCompanyId,
        completePaidCheckout,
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
        addCorporateAccount,
        updateCorporateAccountDistance,
        updateCorporateAccountDiscount,
        updateCorporateAccountDetails,
        addDomainToAccount,
        broadcastMessages,
        unreadBroadcastCount,
        readBroadcastIds,
        markBroadcastsAsRead,
        refreshBroadcasts,
        refreshOrders,
        ensureCorporateAccountsLoaded,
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
