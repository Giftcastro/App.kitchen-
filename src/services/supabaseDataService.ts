import { supabase, isSupabaseConfigured } from '../config/supabase';
import type { ServerCart } from '../utils/savedCart';
import type { StatusLogActor, StatusLogEntry } from '../utils/statusLog';
import { deleteAllAvatarsFor } from './avatars';
import type { AutomationJob, AutomationJobKey } from '../utils/automationJobs';
import {
  MenuCategory,
  MenuItem,
  OrderHistoryItem,
  CartItem,
  OrderStatus,
  CorporateAccount,
  CompanyDomain,
  UserRole,
  BroadcastNotification,
  EmailRoutingDirectory,
  PersonalDiscount,
  DeliverySite,
} from '../types';
import { mapDbSites, siteLabel } from '../utils/deliverySites';

/**
 * Service to interface directly with live Supabase PostgreSQL tables
 * with real-time updates and graceful offline resilience.
 */

function numberOrUndefined(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : undefined;
}

// ============================================================================
// 1. MENU CATEGORIES & ITEMS (Live DB with Hero Images & Ingredients)
// ============================================================================

export async function fetchCategoriesFromDb(): Promise<MenuCategory[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('menu_categories')
    .select('*')
    .order('display_order', { ascending: true });

  if (error || !data) {
    console.warn('Error fetching menu categories from Supabase:', error);
    return [];
  }

  return data.map((row: any) => ({
    id: row.id,
    name: row.name,
    slug: row.slug || row.name.toLowerCase().replace(/\s+/g, '-'),
    menuType: row.menu_type || 'standard',
    heroImage:
      row.hero_image_url ||
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&auto=format&fit=crop&q=80',
    displayOrder: row.display_order ?? row.sort_order ?? 1,
    isActive: row.is_active ?? true,
    addOns: Array.isArray(row.add_ons) ? row.add_ons : [],
  }));
}

export async function fetchMenuItemsFromDb(): Promise<MenuItem[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('menu_items')
    .select('*, menu_categories(name, add_ons, hero_image_url)')
    .order('name', { ascending: true });

  if (error || !data) {
    console.warn('Error fetching menu items from Supabase:', error);
    return [];
  }

  return data.map((row: any) => {
    const standardPrice = parseFloat(row.price_regular || row.price || '80');
    const largePrice = row.price_large ? parseFloat(row.price_large) : undefined;
    const catAddOns = Array.isArray(row.menu_categories?.add_ons)
      ? row.menu_categories.add_ons
      : [];

    return {
      id: row.id,
      categoryId: row.category_id,
      name: row.name,
      description: row.description || '',
      // Empty when the menu gives none: the dish card then hides the ingredients line.
      ingredients: row.ingredients || '',
      dietaryTags: Array.isArray(row.dietary_tags) ? row.dietary_tags : [],
      price: standardPrice,
      prices: {
        standard: standardPrice,
        large: largePrice,
      },
      addOns: catAddOns,
      categoryName: row.menu_categories?.name || undefined,
      menuType: row.menu_type || 'standard',
      isAvailable: row.is_available ?? true,
      calories: row.calories || undefined,
    };
  });
}

// 2. CHEF'S CHOICE CYCLE: see services/cycleMenuService.ts (migration v21)
// ============================================================================
// 3. ORDERS, REALTIME TRACKER & KITCHEN DISPATCH
// ============================================================================

// Order lines are read with * so the app works whichever columns the database has: naming a
// column that a migration has not added yet (cycle_dish_id before v21) fails the whole query.
function mapDbOrderToHistoryItem(ord: any, profile?: any): OrderHistoryItem {
  const customerName = profile?.full_name || ord.customer_name || '';
  const customerEmail = profile?.email || ord.customer_email || '';
  const companyName = ord.company_name_snapshot || profile?.companies?.name || ord.company_name || '';
  const location =
    ord.company_location ||
    (profile?.location_name ? `${profile.location_name}${profile.building_name ? ` • ${profile.building_name}` : ''}` : '');

  return {
    id: ord.id,
    userId: ord.user_id,
    customerName: customerName || undefined,
    customerEmail: customerEmail || undefined,
    companyName: companyName || undefined,
    orderNumber: ord.order_number || `ORD-${ord.id.substring(0, 8)}`,
    targetDeliveryDate: ord.target_delivery_date,
    deliveryDateFormatted: ord.delivery_date_formatted || ord.target_delivery_date,
    // Every order is delivered at lunchtime; older rows stored '12:00 PM Sharp', which is no longer promised.
    deliverySlot: 'Lunchtime delivery',
    deliveryFloor: ord.delivery_floor || profile?.delivery_floor || '',
    companyLocation: location,
    deliveryAddress: ord.delivery_address || undefined,
    items: (ord.order_items || []).map((item: any) => {
      const dishName = item.dish_name || 'Standard Dish';
      const lowerDish = dishName.toLowerCase();
      // cycle_dish_id marks Chef's Choice lines from v21; older lines are recognised by name.
      const isChefsChoice =
        !!item.cycle_dish_id ||
        (!item.menu_item_id &&
        (lowerDish.includes("chef's") ||
          lowerDish.includes('chef’s') ||
          lowerDish.includes('curry of the day') ||
          lowerDish.includes('gourmet sandwich of the day')));
      return {
        id: item.id,
        menuItem: {
          id: item.menu_item_id || (isChefsChoice ? `cyc_${item.id}` : item.id),
          categoryId: isChefsChoice ? 'cat_chefs_choice' : 'cat_standard',
          categoryName: isChefsChoice ? "Chef's Choice" : undefined,
          name: dishName,
          description: '',
          ingredients: '',
          dietaryTags: [],
          price: parseFloat(item.unit_price || '80'),
          menuType: isChefsChoice ? ('chefs_choice' as const) : ('standard' as const),
          isAvailable: true,
          cycleDishId: item.cycle_dish_id || undefined,
        },
        quantity: item.quantity,
        size: item.size || 'standard',
        selectedAddOns: item.selected_add_ons || [],
        // Choices such as the bread (v24), as they were when ordered.
        selectedOptions: Array.isArray(item.selected_options) && item.selected_options.length > 0 ? item.selected_options : undefined,
        allergyNotes: item.allergy_notes,
        targetDeliveryDate: ord.target_delivery_date,
        unitPrice: parseFloat(item.unit_price || '80'),
        totalPrice: parseFloat(item.total_price || '80'),
      };
    }),
    itemSubtotal: parseFloat(ord.item_subtotal || '0'),
    discountType: ord.discount_type || 'percentage',
    discountValue: parseFloat(ord.discount_value || '0'),
    discountZar: parseFloat(ord.discount_zar || '0'),
    discountPercentage: ord.discount_type === 'percentage' ? parseFloat(ord.discount_value || '0') : 0,
    // Each reduction on its own, from v23. Older orders have none of these.
    companyDiscountZar: numberOrUndefined(ord.company_discount_zar),
    mealSubsidyZar: numberOrUndefined(ord.meal_subsidy_zar),
    personalDiscountType: ord.personal_discount_type || undefined,
    personalDiscountValue: numberOrUndefined(ord.personal_discount_value),
    personalDiscountZar: numberOrUndefined(ord.personal_discount_zar),
    deliveryFee: parseFloat(ord.delivery_fee || '0'),
    vatAmount: parseFloat(ord.vat_amount || '0'),
    totalPaid: parseFloat(ord.total_amount || '0'),
    paymentMethod: ord.payment_method || 'Instant EFT',
    paymentReference: ord.payment_reference || '',
    status: (ord.status as OrderStatus) || 'paid_scheduled',
    stage: (ord.stage as 1 | 2 | 3 | 4) || 1,
    createdAt: ord.created_at,
    itnVerifiedAt: ord.itn_verified_at,
    taxInvoiceNumber: ord.tax_invoice_number || `INV-${ord.id.substring(0, 8)}`,
    rating: ord.rating_score
      ? {
          rating: ord.rating_score,
          feedback: ord.rating_feedback || undefined,
          submittedAt: ord.rated_at || ord.updated_at,
        }
      : undefined,
    dispute: ord.is_disputed
      ? {
          reportedAt: ord.dispute_reported_at || ord.updated_at,
          reason: ord.dispute_reason || '',
          supportTicketRef: ord.dispute_ticket_ref || '',
          status: 'investigating' as const,
        }
      : undefined,
  };
}

export async function fetchUserOrdersFromDb(userId: string): Promise<OrderHistoryItem[]> {
  if (!isSupabaseConfigured() || !userId) return [];

  const [ordersRes, profileRes] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        *,
        order_items (
          *
        )
      `)
      .eq('user_id', userId)
      // Customers never see unpaid or cancelled orders.
      .not('status', 'in', '(pending_payment,cancelled)')
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name, email, location_name, building_name, delivery_floor, companies(id, name)')
      .eq('id', userId)
      .maybeSingle(),
  ]);

  if (ordersRes.error || !ordersRes.data) {
    return [];
  }

  const profile = profileRes.data;
  return ordersRes.data.map((ord: any) => mapDbOrderToHistoryItem(ord, profile));
}

export async function fetchAllOrdersFromDb(): Promise<OrderHistoryItem[]> {
  if (!isSupabaseConfigured()) return [];

  const [ordersRes, profilesRes] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        *,
        order_items (
          *
        )
      `)
      .neq('status', 'pending_payment')
      .order('created_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('id, full_name, email, location_name, building_name, delivery_floor, companies(id, name)'),
  ]);

  if (ordersRes.error || !ordersRes.data) {
    console.warn('Error fetching all orders from Supabase:', ordersRes.error);
    return [];
  }

  const profileMap = new Map<string, any>();
  (profilesRes.data || []).forEach((p: any) => {
    profileMap.set(p.id, p);
  });

  return ordersRes.data.map((ord: any) => {
    const prof = profileMap.get(ord.user_id);
    return mapDbOrderToHistoryItem(ord, prof);
  });
}

export async function fetchAllOrdersForDateFromDb(targetDate: string): Promise<OrderHistoryItem[]> {
  if (!isSupabaseConfigured()) return [];

  const [ordersRes, profilesRes] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        *,
        order_items (
          *
        )
      `)
      .eq('target_delivery_date', targetDate)
      .neq('status', 'pending_payment'),
    supabase
      .from('profiles')
      .select('id, full_name, email, location_name, building_name, delivery_floor, companies(id, name)'),
  ]);

  if (ordersRes.error || !ordersRes.data) {
    return [];
  }

  const profileMap = new Map<string, any>();
  (profilesRes.data || []).forEach((p: any) => {
    profileMap.set(p.id, p);
  });

  return ordersRes.data.map((ord: any) => {
    const prof = profileMap.get(ord.user_id);
    return mapDbOrderToHistoryItem(ord, prof);
  });
}

export interface CheckoutCartPayload {
  floor?: string;
  dates: {
    date: string;
    items: {
      menuItemId: string;
      size: 'standard' | 'large';
      quantity: number;
      addOns: string[];
      options?: string[];
      allergyNotes?: string;
    }[];
  }[];
}

export interface PayFastCheckout {
  intentId: string;
  amount: number;
  orderNumbers: string[];
  /** Absent when discounts covered the whole checkout (v28): nothing to pay. */
  redirectUrl?: string;
  /** True when the server confirmed the orders itself because the total was R 0 (v28). */
  covered?: boolean;
}

/** The server prices the cart, creates pending orders and signs the PayFast request. */
export async function createPayFastCheckout(cart: CheckoutCartPayload): Promise<PayFastCheckout> {
  const { data, error } = await supabase.functions.invoke('payfast-create-payment', { body: cart });
  if (error) {
    // Validation failures come back as JSON with a customer-readable message.
    const body = await (error as any).context?.json?.().catch(() => null);
    throw new Error(body?.error || 'Unable to start checkout. Please try again.');
  }
  return data as PayFastCheckout;
}

/**
 * Order status changes since a moment, newest first (v28 `order_status_log`). Staff only: the
 * database returns nothing to anyone else. Null when it could not be loaded.
 */
export async function fetchOrderStatusLogFromDb(sinceIso: string, limit = 500): Promise<StatusLogEntry[] | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('order_status_log')
    .select('id, order_id, from_status, to_status, changed_by, actor, changed_at, orders(order_number, target_delivery_date, company_name_snapshot)')
    .gte('changed_at', sinceIso)
    .order('changed_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error || !data) return null;

  const ids = [...new Set(data.map((r: any) => r.changed_by).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data: people } = await supabase.from('profiles').select('id, full_name').in('id', ids);
    (people || []).forEach((p: any) => names.set(p.id, p.full_name || ''));
  }

  return data.map((r: any) => {
    const order = Array.isArray(r.orders) ? r.orders[0] : r.orders;
    return {
      id: Number(r.id),
      orderId: r.order_id,
      orderNumber: order?.order_number || '',
      deliveryDate: order?.target_delivery_date || null,
      companyName: order?.company_name_snapshot || '',
      fromStatus: r.from_status ?? null,
      toStatus: r.to_status,
      actor: r.actor as StatusLogActor,
      changedBy: r.changed_by ?? null,
      changedByName: (r.changed_by && names.get(r.changed_by)) || '',
      changedAt: r.changed_at,
    };
  });
}

/** The person's cart as saved on the server (v28 `saved_carts`). Only they can read it. */
export async function fetchSavedCartFromDb(userId: string): Promise<ServerCart> {
  if (!isSupabaseConfigured()) return { status: 'unavailable' };
  try {
    const { data, error } = await supabase.from('saved_carts').select('items').eq('user_id', userId).maybeSingle();
    if (error) return { status: 'unavailable' };
    return data ? { status: 'found', items: data.items } : { status: 'none' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Replaces the person's server copy. An empty list is kept too, so other devices see it was emptied. */
export async function saveCartToDb(userId: string, items: unknown[]): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const { error } = await supabase.from('saved_carts').upsert({ user_id: userId, items }, { onConflict: 'user_id' });
    return !error;
  } catch {
    return false;
  }
}

export type PaymentIntentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'amount_mismatch' | 'covered';

export async function fetchPaymentIntentStatus(intentId: string): Promise<PaymentIntentStatus | null> {
  const { data, error } = await supabase
    .from('payment_intents')
    .select('status')
    .eq('id', intentId)
    .maybeSingle();
  return error || !data ? null : (data.status as PaymentIntentStatus);
}

/**
 * Closes the customer's own unpaid checkout after they cancelled on PayFast (v35), so it
 * stops counting towards the checkout-attempt limit. Returns the checkout's status afterwards:
 * 'cancelled' normally, or 'paid' if PayFast confirmed payment first. null when it could not
 * be reached; the checkout then simply expires on its own after 60 minutes.
 */
export async function cancelMyCheckout(intentId: string): Promise<PaymentIntentStatus | null> {
  const { data, error } = await supabase.rpc('cancel_my_checkout', { p_intent: intentId });
  if (error || typeof data !== 'string' || data === 'unknown_intent') return null;
  return data as PaymentIntentStatus;
}

export async function updateOrderStatusInDb(
  orderId: string,
  newStatus: OrderStatus,
  newStage: 1 | 2 | 3 | 4
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from('orders')
    .update({
      status: newStatus,
      stage: newStage,
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  return !error;
}

export async function updateBatchOrderStatusesInDb(
  orderIds: string[],
  newStatus: OrderStatus,
  newStage: 1 | 2 | 3 | 4
): Promise<boolean> {
  if (!isSupabaseConfigured() || orderIds.length === 0) return false;

  const { error } = await supabase
    .from('orders')
    .update({
      status: newStatus,
      stage: newStage,
      updated_at: new Date().toISOString(),
    })
    .in('id', orderIds);

  return !error;
}

export async function submitOrderRatingInDb(
  orderId: string,
  rating: number,
  feedback?: string
): Promise<boolean> {
  if (!isSupabaseConfigured() || !orderId) return false;

  const changes: Record<string, unknown> = {
    rating_score: rating,
    rated_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  // Changing only the stars keeps any comment already written.
  if (feedback !== undefined) changes.rating_feedback = feedback.trim() || null;

  const { data, error } = await supabase.from('orders').update(changes).eq('id', orderId).select('id');

  // No row back means the database refused it, for example because the order is not delivered.
  return !error && Array.isArray(data) && data.length === 1;
}

export async function reportOrderDisputeInDb(
  orderId: string,
  reason: string,
  supportTicketRef: string
): Promise<boolean> {
  if (!isSupabaseConfigured() || !orderId) return false;

  const { error } = await supabase
    .from('orders')
    .update({
      status: 'unfulfilled',
      is_disputed: true,
      dispute_reason: reason,
      dispute_ticket_ref: supportTicketRef,
      dispute_reported_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);

  return !error;
}

// ============================================================================
// 4. ADMIN MENU CRUD (Adding/Editing dishes & categories in real time)
// ============================================================================

export async function adminAddMenuItemToDb(item: Omit<MenuItem, 'id'>): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await supabase
    .from('menu_items')
    .insert({
      category_id: item.categoryId,
      name: item.name,
      description: item.description,
      ingredients: item.ingredients,
      dietary_tags: item.dietaryTags,
      price_regular: item.price,
      price_large: item.prices?.large || null,
      menu_type: item.menuType,
      is_available: true,
    })
    .select('id')
    .single();

  if (error || !data) {
    console.warn('Error adding menu item to Supabase:', error);
    return null;
  }

  return data.id;
}

export async function adminUpdateMenuItemInDb(
  id: string,
  updates: Partial<MenuItem>
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const dbUpdates: any = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.description !== undefined) dbUpdates.description = updates.description;
  if (updates.ingredients !== undefined) dbUpdates.ingredients = updates.ingredients;
  if (updates.dietaryTags !== undefined) dbUpdates.dietary_tags = updates.dietaryTags;
  if (updates.price !== undefined) dbUpdates.price_regular = updates.price;
  if (updates.prices?.large !== undefined) dbUpdates.price_large = updates.prices.large;
  if (updates.categoryId !== undefined) dbUpdates.category_id = updates.categoryId;
  if (updates.menuType !== undefined) dbUpdates.menu_type = updates.menuType;
  if (updates.isAvailable !== undefined) dbUpdates.is_available = updates.isAvailable;

  const { error } = await supabase.from('menu_items').update(dbUpdates).eq('id', id);

  return !error;
}

export async function adminArchiveMenuItemInDb(id: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from('menu_items')
    .update({ is_available: false, updated_at: new Date().toISOString() })
    .eq('id', id);

  return !error;
}

export async function adminAddCategoryToDb(cat: Omit<MenuCategory, 'id'>): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await supabase
    .from('menu_categories')
    .insert({
      name: cat.name,
      slug: cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-'),
      menu_type: cat.menuType || 'standard',
      hero_image_url: cat.heroImage,
      display_order: cat.displayOrder || 1,
      is_active: true,
      add_ons: cat.addOns || [],
    })
    .select('id')
    .single();

  if (error || !data) {
    console.warn('Error adding category to Supabase:', error);
    return null;
  }

  return data.id;
}

export async function adminUpdateCategoryInDb(
  id: string,
  updates: Partial<MenuCategory>
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const dbUpdates: any = { updated_at: new Date().toISOString() };
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
  if (updates.heroImage !== undefined) dbUpdates.hero_image_url = updates.heroImage;
  if (updates.menuType !== undefined) dbUpdates.menu_type = updates.menuType;
  if (updates.displayOrder !== undefined) dbUpdates.display_order = updates.displayOrder;
  if (updates.isActive !== undefined) dbUpdates.is_active = updates.isActive;
  if (updates.addOns !== undefined) dbUpdates.add_ons = updates.addOns;

  const { error } = await supabase.from('menu_categories').update(dbUpdates).eq('id', id);

  return !error;
}

// ============================================================================
// 5. CORPORATE WHITELIST & DOMAINS
// ============================================================================

export async function fetchWhitelistedDomainsFromDb(): Promise<CompanyDomain[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('company_domains')
    .select('*, companies(name, distance_km)')
    .eq('is_active', true);

  if (error || !data) {
    return [];
  }

  return data.map((row: any) => ({
    id: row.id,
    domain: row.domain,
    companyName: row.companies?.name || 'Partner Company',
    locationName: `${row.companies?.name || 'Corporate'} Campus`,
    buildingName: 'Building 1',
    deliveryFloor: 'Floor 3 (Reception Pantry)',
    distanceKm: parseFloat(row.companies?.distance_km || '8.0'),
    isActive: row.is_active,
  }));
}

export async function fetchCorporateAccountsFromDb(): Promise<CorporateAccount[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('companies')
    .select(`
      *,
      company_domains (domain),
      delivery_locations (*, dropoff_floors (*)),
      profiles (id, role)
    `)
    .order('created_at', { ascending: true });

  if (error) {
    console.warn('Error fetching corporate accounts from Supabase:', error);
    return [];
  }

  // Someone registering has no company yet, so RLS returns nothing. They get
  // the sign-up directory instead: names and sites only, no commercial terms.
  let rows: any[] = data || [];
  if (rows.length === 0) {
    const { data: directory } = await supabase.rpc('signup_company_directory');
    rows = Array.isArray(directory) ? directory : [];
  }

  return rows.map((comp: any) => {
    const domains = (comp.company_domains || []).map((d: any) => d.domain).filter(Boolean);
    const sites = mapDbSites(comp.delivery_locations);
    const locations: string[] = [];
    sites.forEach((site) => {
      const label = siteLabel(site);
      if (label && !locations.includes(label)) locations.push(label);
    });

    const discountVal = parseFloat(comp.discount_value || '0');
    // Customers only: an admin previewing a company is linked to it too.
    const realUserCount = Array.isArray(comp.profiles)
      ? comp.profiles.filter((p: any) => !p.role || p.role === 'user').length
      : 0;

    return {
      id: comp.id,
      companyName: comp.name,
      domains,
      activeUsersCount: realUserCount,
      locations: locations.length > 0 ? locations : comp.street_address ? [comp.street_address] : [],
      sites,
      distanceKm: parseFloat(comp.distance_km || '8.0'),
      discountType: comp.discount_type || 'percentage',
      discountValue: discountVal,
      discountPercentage: comp.discount_type === 'percentage' ? discountVal : undefined,
      billingEmail: comp.billing_email || '',
      mealSubsidyAmount: comp.meal_subsidy_amount !== undefined && comp.meal_subsidy_amount !== null ? parseFloat(comp.meal_subsidy_amount) : 0,
      deliveryFeeMode: comp.delivery_fee_mode || 'distance',
      flatFeeAmount: comp.flat_fee_amount !== undefined && comp.flat_fee_amount !== null ? parseFloat(comp.flat_fee_amount) : 20.0,
      isActive: comp.is_active !== false,
      createdAt: comp.created_at || new Date().toISOString(),
    };
  });
}

// ============================================================================
// 6. PUBLIC HOLIDAYS (Live from Supabase)
// ============================================================================

export async function fetchPublicHolidaysFromDb(): Promise<string[]> {
  const entries = await fetchPublicHolidayEntriesFromDb();
  return entries.map((e) => e.date);
}

export async function fetchPublicHolidayEntriesFromDb(): Promise<{ date: string; name: string }[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('public_holidays')
    .select('holiday_date, name')
    .order('holiday_date', { ascending: true });

  if (error || !data) {
    return [];
  }

  return data
    .filter((r: any) => Boolean(r?.holiday_date))
    .map((r: any) => ({
      date: String(r.holiday_date),
      name: String(r.name || 'Public Holiday'),
    }));
}

// ============================================================================
// 7. BROADCAST NOTIFICATIONS (Live from Supabase)
// ============================================================================

export async function fetchBroadcastMessagesFromDb(): Promise<BroadcastNotification[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('broadcast_messages')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.warn('Error fetching broadcast messages from Supabase:', error);
    return [];
  }

  return data.map((b: any) => {
    const aud = String(b.target_audience || 'all');
    const isPersonal = aud.startsWith('Active') || aud.startsWith('User:') || aud.includes('@');
    const isCompany = aud !== 'all' && aud !== 'All Customers' && !isPersonal;
    return {
      id: b.id,
      title: b.title,
      body: b.message,
      targetAudience: aud,
      recipientCount: Number(b.recipient_count) || (aud.startsWith('User:') ? 1 : 0),
      // Set by migration_v18 on messages about one delivery day; opens that order.
      deliveryDate: b.delivery_date || undefined,
      sentAt: b.created_at,
      channel: isPersonal ? 'me' : isCompany ? 'company' : 'kitchenco',
    };
  });
}

export async function sendBroadcastMessageToDb(
  title: string,
  message: string,
  targetAudience: string = 'all',
  recipientCount?: number
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const user = (await supabase.auth.getUser()).data.user;
  const { error } = await supabase
    .from('broadcast_messages')
    .insert({
      title,
      message,
      target_audience: targetAudience,
      sender_id: user?.id || null,
      is_active: true,
      recipient_count: recipientCount ?? null,
    });

  if (error) {
    console.warn('Error inserting broadcast into Supabase:', error);
    return false;
  }
  return true;
}

// ============================================================================
// 8. ADMIN USER MANAGEMENT (Live from Supabase Profiles)
// ============================================================================

export interface DbManagedUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
  companyName: string;
  /** False for a customer who confirmed their email but never chose a company. */
  hasCompany: boolean;
  companyId?: string;
  /** The delivery site (delivery_locations.id) the person is at. */
  deliveryLocationId?: string;
  locationName?: string;
  deliveryFloor: string;
  isActive: boolean;
  joinedDate: string;
}

/** A customer who finished sign-up and can receive messages and order. */
export const isReachableCustomer = (u: DbManagedUser): boolean =>
  u.role === 'user' && u.hasCompany && u.isActive;

export async function fetchAdminUsersFromDb(): Promise<DbManagedUser[]> {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('*, companies(name)')
    .order('created_at', { ascending: false });

  if (error || !data) {
    console.warn('Error fetching profiles from Supabase:', error);
    return [];
  }

  return data.map((p: any) => ({
    id: p.id,
    fullName: p.full_name || p.email.split('@')[0],
    email: p.email,
    phoneNumber: p.phone_number || undefined,
    role: (p.role as UserRole) || 'user',
    companyName:
      p.companies?.name ||
      (p.role === 'admin' ? 'Kitchen Co Administration' : p.role === 'chef' ? 'Kitchen Co Culinary Hub' : 'Sign-up not finished'),
    hasCompany: Boolean(p.company_id),
    companyId: p.company_id || undefined,
    deliveryLocationId: p.delivery_location_id || undefined,
    locationName: p.location_name || undefined,
    deliveryFloor: p.delivery_floor || '',
    isActive: !p.is_suspended,
    joinedDate: p.created_at || new Date().toISOString(),
  }));
}

export type CompanySite = Pick<DeliverySite, 'id' | 'locationName' | 'buildingName'>;

/** A company's delivery sites, with their ids. For moving a customer. */
export async function adminFetchCompanySitesFromDb(companyId: string): Promise<CompanySite[]> {
  if (!isSupabaseConfigured() || !companyId) return [];
  const { data, error } = await supabase
    .from('delivery_locations')
    .select('*')
    .eq('company_id', companyId)
    .order('location_name');
  if (error || !data) return [];
  return data
    .filter((l: any) => l.is_active !== false)
    .map((l: any) => ({ id: l.id, locationName: l.location_name || '', buildingName: l.building_name || '' }));
}

export interface MoveCustomerResult {
  companyName: string;
  locationName: string;
  deliveryFloor: string;
  /** Orders already placed, still to be delivered as booked (to the old site). */
  ordersStillBooked: number;
}

/**
 * Moves a customer to another company and one of its sites (migration v24). Their account,
 * orders and history stay. The database checks it is an admin, a customer, an active company
 * and that company's own site, and sends the customer a message.
 */
export async function adminMoveCustomerInDb(
  userId: string,
  companyId: string,
  locationId: string
): Promise<{ ok: true; result: MoveCustomerResult } | { ok: false; message: string }> {
  if (!isSupabaseConfigured()) return { ok: false, message: 'Not connected to the database.' };
  const { data, error } = await supabase.rpc('admin_move_customer', {
    p_user: userId,
    p_company: companyId,
    p_location: locationId,
  });
  if (error || !data) {
    const message = error?.message || 'The customer was not moved.';
    return {
      ok: false,
      message: /admin_move_customer/.test(message) && /does not exist|schema cache/i.test(message)
        ? 'Moving customers switches on once migration v24 has been run on the database.'
        : message,
    };
  }
  return {
    ok: true,
    result: {
      companyName: data.companyName,
      locationName: data.locationName,
      deliveryFloor: data.deliveryFloor,
      ordersStillBooked: Number(data.ordersStillBooked) || 0,
    },
  };
}

export async function adminUpdateUserRoleInDb(
  userId: string,
  newRole: UserRole
): Promise<boolean> {
  if (!isSupabaseConfigured() || !userId) return false;

  // The database decides whether this is allowed (admins only, never your own role).
  // A refused change can come back with no error and no rows, so the saved row is checked.
  const { data, error } = await supabase
    .from('profiles')
    .update({ role: newRole, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id, role');

  return !error && Array.isArray(data) && data.length === 1 && data[0].role === newRole;
}

export async function adminToggleUserSuspendInDb(
  userId: string,
  isSuspended: boolean
): Promise<boolean> {
  if (!isSupabaseConfigured() || !userId) return false;

  const { data, error } = await supabase
    .from('profiles')
    .update({ is_suspended: isSuspended, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id, is_suspended');

  return !error && Array.isArray(data) && data.length === 1 && data[0].is_suspended === isSuspended;
}

/** Deletes the person and keeps their orders anonymised. Returns an error message, or null. */
export async function adminDeleteUserFromDb(userId: string): Promise<string | null> {
  if (!isSupabaseConfigured() || !userId) return 'The database is not available.';

  const { error } = await supabase.rpc('anonymise_customer', { p_user: userId });
  if (error) return error.message;
  // Storage files are not removed by the database; delete the person's photos here.
  await deleteAllAvatarsFor(userId).catch(() => undefined);
  return null;
}

/** Marks orders Out for Delivery and notifies each customer. Returns the number moved, or null. */
export async function markOrdersOutForDeliveryInDb(orderIds: string[]): Promise<number | null> {
  if (!isSupabaseConfigured() || orderIds.length === 0) return null;

  const { data, error } = await supabase.rpc('admin_mark_out_for_delivery', { p_order_ids: orderIds });
  return error ? null : Number(data);
}

export interface CustomerComplaint {
  id: string;
  ticketRef: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  companyName: string;
  orderId: string | null;
  category: string;
  body: string;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
  /** When the team was emailed about it, or null if not yet. */
  alertSentAt: string | null;
  /** The last email result, e.g. "sent to iwantykc@…" or "not sent: email is not configured". */
  alertStatus: string | null;
}

/** Saves a complaint and returns its ticket reference, or null if it could not be saved. */
export async function submitComplaintToDb(
  userId: string,
  category: string,
  body: string,
  orderId?: string
): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await supabase
    .from('customer_complaints')
    .insert({ user_id: userId, category, body: body.trim().slice(0, 2000), order_id: orderId || null })
    .select('ticket_ref')
    .single();

  return error || !data ? null : data.ticket_ref;
}

export async function fetchComplaintsFromDb(): Promise<CustomerComplaint[]> {
  if (!isSupabaseConfigured()) return [];

  const [complaintsRes, profilesRes] = await Promise.all([
    supabase.from('customer_complaints').select('*').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, email, companies(name)'),
  ]);

  if (complaintsRes.error || !complaintsRes.data) return [];

  const people = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
  return complaintsRes.data.map((c: any) => {
    const person: any = people.get(c.user_id);
    return {
      id: c.id,
      ticketRef: c.ticket_ref,
      userId: c.user_id,
      customerName: person?.full_name || (c.user_id ? 'Customer' : 'Anonymised customer'),
      customerEmail: person?.email || '',
      companyName: person?.companies?.name || '',
      orderId: c.order_id,
      category: c.category,
      body: c.body,
      status: c.status,
      createdAt: c.created_at,
      resolvedAt: c.resolved_at,
      alertSentAt: c.alert_sent_at ?? null,
      alertStatus: c.alert_status ?? null,
    };
  });
}

/** Marks a complaint resolved, or reopens it. Admins only; the database refuses anyone else. */
export async function setComplaintStatusInDb(id: string, status: 'open' | 'resolved'): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { data, error } = await supabase
    .from('customer_complaints')
    .update({ status, resolved_at: status === 'resolved' ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id');
  return !error && Array.isArray(data) && data.length === 1;
}

export async function fetchPlatformSetting<T>(key: string): Promise<T | null> {
  if (!isSupabaseConfigured()) return null;

  const { data, error } = await supabase
    .from('platform_settings')
    .select('setting_value')
    .eq('setting_key', key)
    .maybeSingle();
  return error || !data ? null : (data.setting_value as T);
}

export async function savePlatformSetting(key: string, value: unknown): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const { error } = await supabase
    .from('platform_settings')
    .upsert({ setting_key: key, setting_value: value, updated_at: new Date().toISOString() }, { onConflict: 'setting_key' });
  return !error;
}

export interface ManifestRun {
  at: string;
  status: string;
  orders: number;
  meals: number;
  date: string;
  to?: string;
}

const toAutomationJob = (row: any): AutomationJob => ({
  key: row.job_key,
  enabled: Boolean(row.enabled),
  runAt: String(row.run_at || '').slice(0, 5),
  lastRunOn: row.last_run_on || undefined,
  lastResult: row.last_result || undefined,
});

/** The automatic jobs (migration v25). Null if they could not be read (v25 not run yet). */
export async function fetchAutomationJobsFromDb(): Promise<AutomationJob[] | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await supabase
    .from('automation_jobs')
    .select('job_key, enabled, run_at, last_run_on, last_result');
  if (error || !data) return null;
  return data.map(toAutomationJob);
}

export async function adminSetAutomationJobInDb(
  key: AutomationJobKey,
  enabled: boolean,
  runAt: string
): Promise<{ ok: true; job: AutomationJob } | { ok: false; message: string }> {
  if (!isSupabaseConfigured()) return { ok: false, message: 'Not connected to the database.' };
  const { data, error } = await supabase.rpc('admin_set_automation_job', {
    p_job_key: key,
    p_enabled: enabled,
    p_run_at: runAt,
  });
  if (error || !data) return { ok: false, message: error?.message || 'The change was not saved.' };
  return { ok: true, job: toAutomationJob(data) };
}

/** Runs the kitchen manifest email immediately. Returns a message describing what happened. */
export async function sendManifestNowFromDb(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('daily-kitchen-manifest', { body: {} });
  if (error) {
    const body = await (error as any).context?.json?.().catch(() => null);
    return body?.error || 'The manifest could not be sent.';
  }
  if (data?.status === 'no orders') return `There are no orders for delivery on ${data.date}, so nothing was sent.`;
  return `Manifest sent for delivery on ${data.date}: ${data.orders} orders, ${data.meals} meals.`;
}

// ============================================================================
// 9. CORPORATE ACCOUNT DB PERSISTENCE (Enrolling & Updating Companies)
// ============================================================================

export async function adminAddCompanyToDb(
  name: string,
  domain: string,
  locations: string[],
  distanceKm: number = 8.0,
  discountType: 'percentage' | 'fixed_zar' = 'percentage',
  discountValue: number = 0,
  billingEmail?: string,
  deliveryFeeMode: 'free' | 'flat' | 'distance' = 'distance',
  flatFeeAmount: number = 20.0
): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;

  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const primaryAddress = locations[0] || `${name.trim()} Head Office, Sandton`;

  // Try inserting with extended columns first, then fallback to base schema columns if migration v5 isn't applied yet
  let compData: { id: string } | null = null;
  const fullPayload: Record<string, any> = {
    name: name.trim(),
    slug: `${slug}-${Date.now().toString().slice(-4)}`,
    street_address: primaryAddress,
    city: 'Johannesburg',
    postal_code: '2196',
    distance_km: distanceKm,
    discount_type: discountType,
    discount_value: discountValue,
    billing_email: billingEmail?.trim() || null,
    delivery_fee_mode: deliveryFeeMode,
    flat_fee_amount: flatFeeAmount,
    is_active: true,
  };

  const { data: firstTry, error: firstErr } = await supabase
    .from('companies')
    .insert(fullPayload)
    .select('id')
    .single();

  if (firstErr || !firstTry) {
    console.warn('Error inserting company into Supabase:', firstErr);
    return null;
  }
  compData = firstTry;

  const companyId = compData.id;

  // Without its domain nobody can register for the company, so a failure here
  // removes the half-made company and reports the whole save as failed.
  if (domain) {
    const { error: domainErr } = await supabase.from('company_domains').insert({
      company_id: companyId,
      domain: domain.trim().toLowerCase(),
      is_active: true,
    });
    if (domainErr) {
      await supabase.from('companies').delete().eq('id', companyId);
      return null;
    }
  }

  if (locations.length > 0 && !(await adminSyncCompanyLocationsInDb(companyId, locations))) {
    await supabase.from('companies').delete().eq('id', companyId);
    return null;
  }

  return companyId;
}

/** One site as admin_save_company_sites takes it. No id: a new site. */
export interface SiteInput {
  id?: string;
  locationName: string;
  buildingName: string;
  streetAddress: string;
  city?: string;
  floors: string[];
}

export interface SaveSitesResult {
  ok: boolean;
  /** The database's reason when the save was refused. */
  error?: string;
  /** Customers moved because their site was removed. */
  customersMoved?: number;
}

/**
 * Saves a company's whole set of sites and floors in one step (migration v29). Sites left out
 * are removed and their customers move to the first site; customers on a removed floor move
 * to the site's first floor. The database checks the caller is an admin.
 */
export async function adminSaveCompanySitesInDb(companyId: string, sites: SiteInput[]): Promise<SaveSitesResult> {
  if (!isSupabaseConfigured() || !companyId) return { ok: false, error: 'The database is not connected.' };
  const { data, error } = await supabase.rpc('admin_save_company_sites', {
    p_company: companyId,
    p_sites: sites.map((s) => ({
      id: s.id || null,
      locationName: s.locationName,
      buildingName: s.buildingName,
      streetAddress: s.streetAddress,
      city: s.city || null,
      floors: s.floors,
    })),
  });
  if (error) return { ok: false, error: error.message || 'The sites could not be saved.' };
  return { ok: true, customersMoved: Number((data as any)?.customersMoved ?? 0) };
}

/** First sites of a new company, from the addresses typed when adding it. */
export async function adminSyncCompanyLocationsInDb(companyId: string, locations: string[]): Promise<boolean> {
  const clean = locations.map((l) => l.trim()).filter(Boolean);
  if (clean.length === 0) return false;
  const result = await adminSaveCompanySitesInDb(
    companyId,
    clean.map((address) => ({ locationName: address, buildingName: address, streetAddress: address, floors: [] }))
  );
  return result.ok;
}

export async function adminUpdateCompanyInDb(
  companyId: string,
  updates: {
    distanceKm?: number;
    discountType?: 'percentage' | 'fixed_zar';
    discountValue?: number;
    isActive?: boolean;
    billingEmail?: string;
    mealSubsidyAmount?: number;
    deliveryFeeMode?: 'free' | 'flat' | 'distance';
    flatFeeAmount?: number;
  }
): Promise<boolean> {
  if (!isSupabaseConfigured() || !companyId) return false;

  const baseUpdates: Record<string, any> = { updated_at: new Date().toISOString() };
  if (updates.distanceKm !== undefined) baseUpdates.distance_km = updates.distanceKm;
  if (updates.discountType !== undefined) baseUpdates.discount_type = updates.discountType;
  if (updates.discountValue !== undefined) baseUpdates.discount_value = updates.discountValue;
  if (updates.isActive !== undefined) baseUpdates.is_active = updates.isActive;

  const extendedUpdates: Record<string, any> = { ...baseUpdates };
  if (updates.billingEmail !== undefined) extendedUpdates.billing_email = updates.billingEmail;
  if (updates.mealSubsidyAmount !== undefined) extendedUpdates.meal_subsidy_amount = updates.mealSubsidyAmount;
  if (updates.deliveryFeeMode !== undefined) extendedUpdates.delivery_fee_mode = updates.deliveryFeeMode;
  if (updates.flatFeeAmount !== undefined) extendedUpdates.flat_fee_amount = updates.flatFeeAmount;

  // No fallback: a failed save must show as failed, never as a partial save.
  if (extendedUpdates.billing_email === '') extendedUpdates.billing_email = null;
  const { data, error } = await supabase
    .from('companies')
    .update(extendedUpdates)
    .eq('id', companyId)
    .select('id');
  return !error && Array.isArray(data) && data.length === 1;
}

// ============================================================================
// Personal discounts (v23): one per person, on top of their company's. Admins only;
// a customer can read only their own.
// ============================================================================

function toPersonalDiscount(row: any): PersonalDiscount {
  return {
    userId: row.user_id,
    discountType: row.discount_type === 'fixed_zar' ? 'fixed_zar' : 'percentage',
    discountValue: parseFloat(row.discount_value || '0'),
    note: row.note || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

/** The signed-in person's own discount, or null. Null too before v23 is run. */
export async function fetchMyPersonalDiscountFromDb(userId: string): Promise<PersonalDiscount | null> {
  if (!isSupabaseConfigured() || !userId) return null;
  const { data, error } = await supabase
    .from('personal_discounts')
    .select('user_id, discount_type, discount_value, note, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return toPersonalDiscount(data);
}

/** Every personal discount, keyed by person. Admins only (others get an empty list). */
export async function adminFetchPersonalDiscountsFromDb(): Promise<Record<string, PersonalDiscount>> {
  if (!isSupabaseConfigured()) return {};
  const { data, error } = await supabase
    .from('personal_discounts')
    .select('user_id, discount_type, discount_value, note, updated_at');
  if (error || !data) return {};
  return Object.fromEntries(data.map((row: any) => [row.user_id, toPersonalDiscount(row)]));
}

/** Gives or changes a person's discount. Returns the database's message when refused. */
export async function adminSetPersonalDiscountInDb(
  userId: string,
  discountType: 'percentage' | 'fixed_zar',
  discountValue: number,
  note?: string
): Promise<{ ok: true; discount: PersonalDiscount } | { ok: false; message: string }> {
  if (!isSupabaseConfigured() || !userId) return { ok: false, message: 'Not connected to the database.' };
  const { data, error } = await supabase
    .from('personal_discounts')
    .upsert(
      { user_id: userId, discount_type: discountType, discount_value: discountValue, note: note?.trim() || null },
      { onConflict: 'user_id' }
    )
    .select('user_id, discount_type, discount_value, note, updated_at')
    .maybeSingle();
  if (error || !data) return { ok: false, message: error?.message || 'The discount was not saved.' };
  return { ok: true, discount: toPersonalDiscount(data) };
}

/** Removes a person's discount. True only if the row is gone. */
export async function adminRemovePersonalDiscountInDb(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !userId) return false;
  const { error } = await supabase.from('personal_discounts').delete().eq('user_id', userId);
  if (error) return false;
  const { data } = await supabase.from('personal_discounts').select('user_id').eq('user_id', userId);
  return Array.isArray(data) && data.length === 0;
}

export async function adminAddDomainToCompanyInDb(
  companyId: string,
  domain: string
): Promise<boolean> {
  if (!isSupabaseConfigured() || !companyId || !domain) return false;

  const { error } = await supabase.from('company_domains').insert({
    company_id: companyId,
    domain: domain.trim().toLowerCase(),
    is_active: true,
  });

  return !error;
}

// ============================================================================
// 10. PLATFORM SETTINGS & EMAIL ROUTING DIRECTORY (Live DB + Local Fallback)
// ============================================================================

export async function fetchEmailRoutingDirectoryFromDb(): Promise<EmailRoutingDirectory | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('setting_value')
      .eq('setting_key', 'email_routing_directory')
      .maybeSingle();

    if (error || !data?.setting_value) return null;
    return data.setting_value as EmailRoutingDirectory;
  } catch {
    return null;
  }
}

/** The support and billing addresses any signed-in user may see. Null if unavailable. */
export async function fetchContactEmailsFromDb(): Promise<Partial<EmailRoutingDirectory> | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const { data, error } = await supabase.rpc('contact_emails');
    return error || !data ? null : (data as Partial<EmailRoutingDirectory>);
  } catch {
    return null;
  }
}

export async function saveEmailRoutingDirectoryToDb(
  directory: EmailRoutingDirectory
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  try {
    const { error } = await supabase
      .from('platform_settings')
      .upsert(
        {
          setting_key: 'email_routing_directory',
          setting_value: directory,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      );
    return !error;
  } catch {
    return false;
  }
}

// ============================================================================
// 11. STAFF INVITATIONS (single use, 5 minutes, one email; see migration v14)
// ============================================================================

export type { StaffInvite } from '../utils/staffInvite';
import type { StaffInvite } from '../utils/staffInvite';

const dbErrorMessage = (error: any, fallback: string) => error?.message || fallback;

/** Creates an invitation. The returned token is shown once and never stored in readable form. */
export async function createStaffInviteInDb(
  email: string,
  role: 'chef' | 'admin'
): Promise<{ id: string; token: string; email: string; role: 'chef' | 'admin'; expiresAt: string }> {
  const { data, error } = await supabase.rpc('create_staff_invite', { p_email: email, p_role: role });
  if (error || !data?.token) throw new Error(dbErrorMessage(error, 'The invitation could not be created.'));
  return data;
}

export async function revokeStaffInviteInDb(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('revoke_staff_invite', { p_id: id });
  return !error && data === true;
}

export async function fetchStaffInvitesFromDb(): Promise<StaffInvite[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await supabase
    .from('staff_invites')
    .select('id, email, role, created_at, expires_at, used_at, revoked_at')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data.map((i: any) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    createdAt: i.created_at,
    expiresAt: i.expires_at,
    usedAt: i.used_at,
    revokedAt: i.revoked_at,
  }));
}

/** Accepts an invitation for the signed-in account. Returns the new role or throws a readable error. */
export async function redeemStaffInviteInDb(token: string, fullName: string, phone: string): Promise<'chef' | 'admin'> {
  const { data, error } = await supabase.rpc('redeem_staff_invite', {
    p_token: token,
    p_full_name: fullName,
    p_phone: phone,
  });
  if (error) throw new Error(dbErrorMessage(error, 'The invitation could not be accepted.'));
  if (data === 'chef' || data === 'admin') return data;
  throw new Error(String(data || '').replace(/^invalid:\s*/, '') || 'This invitation is not valid.');
}
