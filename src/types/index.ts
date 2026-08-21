export interface CompanyDomain {
  id: string;
  domain: string;
  companyName: string;
  locationName: string;
  buildingName: string;
  deliveryFloor?: string;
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
  createdAt: string;
}

export type DietaryTag = 
  | 'Vegetarian' 
  | 'Halaal' 
  | 'Gluten-Free' 
  | 'Vegan' 
  | 'Dairy-Free' 
  | 'Low Carb' 
  | 'Nut-Free';

export type MenuType = 'standard' | 'chefs_choice';

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  menuType: MenuType;
  heroImage: string;
  displayOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  ingredients: string;
  dietaryTags: DietaryTag[];
  price: number;
  menuType: MenuType;
  isAvailable: boolean;
  calories?: number;
}

export interface CartItem {
  id: string;
  menuItem: MenuItem;
  quantity: number;
  allergyNotes?: string;
  targetDeliveryDate: string; // YYYY-MM-DD
  unitPrice: number;
  totalPrice: number;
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
  cutoffDeadlineFormatted: string; // e.g. "Monday, 24 Aug at 10:00 AM SAST"
  noticeBannerText: string;
}
