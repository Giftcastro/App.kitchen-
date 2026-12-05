export interface CompanyDomain {
  id: string;
  domain: string;
  companyName: string;
  locationName: string;
  buildingName: string;
  deliveryFloor?: string;
  distanceKm?: number;
  isActive: boolean;
}

export type UserRole = 'admin' | 'chef' | 'user';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  role: UserRole;
  companyId: string;
  companyName: string;
  locationName: string;
  buildingName: string;
  deliveryFloor: string;
  /** Uploaded photo path, Google photo link, or undefined for initials. See services/avatars.ts */
  avatarUrl?: string;
  createdAt: string;
}

/** A dietary tag name, e.g. "Halaal". The list is editable by admins (table dietary_tags, v21). */
export type DietaryTag = string;

export interface DietaryTagDef {
  id: string;
  name: string;
  displayOrder: number;
  isActive: boolean;
}

export type MenuType = 'standard' | 'chefs_choice';

export interface MenuAddOn {
  name: string;
  price: number;
}

export interface MenuItemPrices {
  standard: number;
  large?: number;
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  menuType: MenuType;
  heroImage: string;
  displayOrder: number;
  isActive?: boolean;
  addOns?: MenuAddOn[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  ingredients: string;
  dietaryTags: DietaryTag[];
  price: number; // Base standard price
  prices?: MenuItemPrices;
  addOns?: MenuAddOn[];
  categoryName?: string;
  menuType: MenuType;
  isAvailable: boolean;
  calories?: number;
  /** Chef's Choice only: the cycle dish behind this placement (for its options). */
  cycleDishId?: string;
}

/** One choice in an option group, e.g. "Brown" in "Bread" (v24). */
export interface OptionChoice {
  id: string;
  groupId: string;
  name: string;
  /** Added to the meal price; 0 for most choices. */
  priceDelta: number;
  isAvailable: boolean;
  displayOrder: number;
}

/** A reusable set of choices, e.g. "Bread". minChoices 0 means optional (v24). */
export interface OptionGroup {
  id: string;
  name: string;
  minChoices: number;
  maxChoices: number;
  isActive: boolean;
  choices: OptionChoice[];
}

/** Which option groups a dish has, in order (table dish_option_groups, v24). */
export interface DishOptionLink {
  id: string;
  menuItemId?: string;
  cycleDishId?: string;
  groupId: string;
  displayOrder: number;
}

/** A choice the customer made, as kept on the cart line and the order line. */
export interface SelectedOption {
  groupId: string;
  group: string;
  choiceId: string;
  choice: string;
  price: number;
}

export interface CartItem {
  id: string;
  menuItem: MenuItem;
  quantity: number;
  size?: 'standard' | 'large';
  selectedAddOns?: MenuAddOn[];
  /** Choices such as the type of bread (v24). Part of the price and of the line's identity. */
  selectedOptions?: SelectedOption[];
  allergyNotes?: string;
  targetDeliveryDate: string; // YYYY-MM-DD
  unitPrice: number;
  totalPrice: number;
}

export interface CycleDayPlan {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  main_meal: string;
  vegetarian_meal: string;
  healthy_meal: string;
  curry_of_the_day: string;
  gourmet_sandwich: string;
}

export interface CycleWeekPlan {
  week: number;
  days: CycleDayPlan[];
}

export type Weekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
export const WEEKDAY_NAMES: Weekday[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** A Chef's Choice rotation week (table cycle_weeks, v21). `id` never changes; order is `position`. */
export interface CycleWeek {
  id: number;
  position: number;
  title: string;
  description: string;
  isActive: boolean;
}

/** A dish in the Chef's Choice library (table cycle_dishes, v21). */
export interface CycleDish {
  id: string;
  name: string;
  description: string;
  ingredients: string;
  dietaryTags: DietaryTag[];
  priceRegular: number;
  priceLarge?: number;
  isAvailable: boolean;
  isDeleted: boolean;
}

/** A dish served on one week, weekday and category (table cycle_day_dishes, v21). */
export interface CycleDayDish {
  id: string;
  weekId: number;
  dayName: Weekday;
  categoryId: string;
  dishId: string;
  displayOrder: number;
}

export interface DeliveryDateOption {
  dateString: string; // YYYY-MM-DD
  dayName: string; // e.g. "Wed"
  dayNumber: number; // e.g. 26
  monthName: string; // e.g. "Aug"
  year: number;
  fullFormattedDate: string; // e.g. "Wednesday, 26 Aug 2026"
  isAvailable: boolean;
  isLocked: boolean;
  isHoliday: boolean;
  holidayName?: string;
  cutoffDeadlineFormatted: string; // e.g. "Monday, 24 Aug at 9:00 AM SAST"
  noticeBannerText: string;
}

export type ThemeMode = 'system' | 'dark' | 'light';
export type BrandTheme = 'Current' | 'MediterraneanPantry';

export interface ThemeColors {
  background: string;
  backgroundSecondary: string;
  surface: string;
  surfaceElevated: string;
  surfaceHighlight: string;
  surfaceBorder: string;
  surfaceBorderLight: string;
  primary: string;
  primaryLight: string;
  primaryDark: string;
  primaryMuted: string;
  primaryGlow: string;
  onPrimary: string;
  brandGold: string;
  onBrandGold: string;
  chipBg: string;
  subtleFill: string;
  subtleFillStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  goldWarning: string;
  goldWarningSurface: string;
  goldWarningBorder: string;
  error: string;
  errorSurface: string;
  errorBorder: string;
  success: string;
  successSurface: string;
  successBorder: string;
  inputBackground: string;
  inputBorder: string;
  inputBorderFocus: string;
  buttonDisabled: string;
  buttonDisabledText: string;
  tagBackground: string;
  tagBorder: string;
  tagText: string;
  glassBackground: string;
  glassBorder: string;
  glassPill: string;
  overlay: string;
  isDark: boolean;
}

export interface BroadcastNotification {
  id: string;
  title: string;
  body: string;
  targetAudience: 'all' | 'company' | 'user' | string;
  companyId?: string;
  targetUserId?: string;
  deliveryDate?: string;
  recipientCount: number;
  sentAt: string;
  channel: 'kitchenco' | 'company' | 'me';
}

export interface SupportComplaintTicket {
  id: string;
  ticketRef: string;
  userId: string;
  userEmail: string;
  problemType: 'order_not_arrived' | 'cancellation' | 'quality_issue' | 'other';
  orderId?: string;
  orderNumber?: string;
  details: string;
  status: 'pending' | 'investigating' | 'resolved';
  createdAt: string;
}

export interface DropoffFloor {
  id: string;
  label: string;
  description: string;
  isDefault?: boolean;
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid_scheduled'
  | 'kitchen_prepping'
  | 'out_for_delivery'
  | 'delivered'
  | 'unfulfilled'
  | 'cancelled';

export interface OrderRating {
  rating: number; // 1 to 5 stars
  feedback?: string;
  submittedAt: string;
}

export interface DisputeInfo {
  reportedAt: string;
  reason: string;
  supportTicketRef: string; // e.g. "TCK-88219"
  status: 'investigating' | 'refunded' | 'resolved';
}

export interface OrderHistoryItem {
  id: string;
  userId?: string;
  customerName?: string;
  customerEmail?: string;
  companyName?: string;
  orderNumber: string; // e.g. "ORD-2026-0826-KCO"
  targetDeliveryDate: string; // YYYY-MM-DD
  deliveryDateFormatted: string;
  deliverySlot: string; // "Lunchtime delivery"
  deliveryFloor: string;
  companyLocation: string;
  /** The site's full street address, recorded by the database when the order was placed (v29). */
  deliveryAddress?: string;
  items: CartItem[];
  itemSubtotal: number;
  discountType?: 'percentage' | 'fixed_zar';
  discountValue?: number;
  discountZar?: number;
  discountPercentage?: number;
  /** Each reduction on its own (v23 onwards). Older orders have only discountZar. */
  companyDiscountZar?: number;
  mealSubsidyZar?: number;
  personalDiscountType?: 'percentage' | 'fixed_zar';
  personalDiscountValue?: number;
  personalDiscountZar?: number;
  deliveryFee: number;
  vatAmount: number; // VAT included in totalPaid (v23 onwards); 0 on older orders
  totalPaid: number;
  paymentMethod: 'Instant EFT' | 'Credit/Debit Card' | 'Masterpass' | 'PayFast Sandbox' | 'PayFast' | 'Company benefits';
  paymentReference: string;
  status: OrderStatus;
  stage: 1 | 2 | 3 | 4;
  createdAt: string;
  itnVerifiedAt?: string;
  taxInvoiceNumber: string; // e.g. "INV-KC-2608-0192"
  rating?: OrderRating;
  dispute?: DisputeInfo;
}

// --- Screen 7 Admin & Dispatch Types ---
export type AdminRoute =
  | 'overview'
  | 'orders'
  | 'companies'
  | 'notifications'
  | 'menu'
  | 'users'
  | 'reports'
  | 'settings';

/** Filter pills on Orders > Active. Delivered orders live under Orders > Past. */
export type ActiveOrderStatusFilter = 'all' | 'preparing' | 'out_for_delivery' | 'unfulfilled';

/** Orders: Active, Past (delivered) and Log (every status change, v28). */
export type OrdersView = 'active' | 'past' | 'log';

/** Where a link into the Orders tab should land. */
export type OrdersNavTarget =
  | { view: 'active'; statusFilter?: ActiveOrderStatusFilter }
  | { view: 'past'; deliveredToday?: boolean };

export interface EmailRoutingDirectory {
  helpSupport: string;
  billingInvoices: string;
  kitchen: string;
  appSender: string;
  adminBackup: string;
  platformMaster: string;
}

export type AdminTab = 'dispatch' | 'menu' | 'cycle' | 'analytics' | 'accounts' | 'broadcasts' | AdminRoute;

export interface AggregatedPrepItem {
  dishId: string;
  dishName: string;
  categoryName: string;
  totalQuantity: number;
  allergyFlagsCount: number;
  allergyNotesSummary?: string[];
}

export interface BatchSiteRecipient {
  orderId?: string;
  orderNumber: string;
  customerName?: string;
  clientName?: string;
  email?: string;
  clientEmail?: string;
  mealName?: string;
  mealsSummary?: string;
  quantity?: number;
  allergyNotes?: string;
}

export interface BatchSiteGroup {
  id: string; // unique site ID
  companyName: string;
  locationName?: string;
  deliveryFloor: string;
  totalMeals: number;
  status: OrderStatus;
  recipients: BatchSiteRecipient[];
}

export interface CycleWeekConfig {
  weekNumber: number; // 1 to 8
  title: string;
  description: string;
  mealCount: number;
  status: 'active_now' | 'scheduled_next' | 'inactive';
}

/**
 * One delivery site of a client company (delivery_locations), with its drop-off floors in
 * order. Only admins can change these; customers choose among them.
 */
export interface DeliverySite {
  id: string;
  /** Short name customers pick, e.g. "Betway JHB". */
  locationName: string;
  buildingName: string;
  /** The full street address, as printed on delivery notes and invoices. */
  streetAddress: string;
  city: string;
  /** Floors customers can choose, first is the default. Empty: the site itself is the drop-off. */
  floors: string[];
}

export interface CorporateAccount {
  id: string;
  companyName: string;
  domains: string[];
  activeUsersCount: number;
  /** Site labels ("Name" or "Name • Building"), as the database accepts them. */
  locations: string[];
  /** The sites with their addresses and floors (empty when not loaded from the database). */
  sites?: DeliverySite[];
  distanceKm: number;
  discountType?: 'percentage' | 'fixed_zar';
  discountValue?: number; // e.g. 10 for 10% or 25 for R25.00
  discountPercentage?: number; // legacy backward compatibility
  billingEmail?: string;
  mealSubsidyAmount?: number;
  deliveryFeeMode?: 'free' | 'flat' | 'distance';
  flatFeeAmount?: number;
  isActive?: boolean;
  createdAt: string;
}

/** A discount an admin gives one person, on top of their company's. */
export interface PersonalDiscount {
  userId: string;
  discountType: 'percentage' | 'fixed_zar';
  discountValue: number;
  note?: string;
  updatedAt?: string;
}

export interface DeliveryFeeTier {
  minKm: number;
  maxKm: number;
  feeZar: number;
  label: string;
}
