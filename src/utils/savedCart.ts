/**
 * The unpaid cart is kept on the device, one copy per signed-in person, so closing the app or
 * signing out and back in does not lose it. What comes back is checked first: a day whose
 * ordering has closed, or a dish taken off the menu, is dropped rather than offered again, and
 * prices are refreshed from the current menu. The server still prices and validates every
 * checkout, so a saved cart can never change what is charged.
 */
import { CartItem, MenuItem } from '../types';

const CART_KEY_PREFIX = '@kitchen_co_cart_v1:';
export const cartStorageKey = (userId: string): string => `${CART_KEY_PREFIX}${userId}`;
// Set when the last copy could not be sent to the server, so this device's copy is the newest.
const CART_UNSYNCED_PREFIX = '@kitchen_co_cart_unsynced_v1:';
export const cartUnsyncedKey = (userId: string): string => `${CART_UNSYNCED_PREFIX}${userId}`;

const MAX_SAVED_LINES = 100;
const MAX_QUANTITY = 20;

export interface RestoreOptions {
  /** Delivery dates (YYYY-MM-DD) still open for ordering. */
  openDates: string[];
  /** The current menu, if known. When empty, dishes cannot be checked and are kept. */
  menuItems?: MenuItem[];
}

export function serializeCart(items: CartItem[]): string {
  return JSON.stringify(items.slice(0, MAX_SAVED_LINES));
}

/** Rebuilds a saved cart, keeping only lines that can still be ordered. Never throws. */
export function restoreSavedCart(raw: string | null | undefined, options: RestoreOptions): CartItem[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const open = new Set(options.openDates);
  const menu = new Map((options.menuItems || []).map((m) => [m.id, m]));
  const restored: CartItem[] = [];

  for (const entry of parsed.slice(0, MAX_SAVED_LINES)) {
    const line = entry as Partial<CartItem> | null;
    if (!line || typeof line !== 'object') continue;
    const saved = line.menuItem;
    if (!saved || typeof saved.id !== 'string' || typeof saved.name !== 'string') continue;
    if (typeof line.id !== 'string' || typeof line.targetDeliveryDate !== 'string') continue;
    if (!open.has(line.targetDeliveryDate)) continue;

    const quantity = Math.floor(Number(line.quantity));
    if (!Number.isFinite(quantity) || quantity < 1) continue;

    // Chef's Choice meals saved before the v21 menu (chef_<week>_<day>_<slot>) no longer exist.
    if (saved.menuType === 'chefs_choice' && !saved.id.startsWith('cyc_')) continue;

    let menuItem = saved as MenuItem;
    // Chef's Choice meals are built per day and are not rows in the menu, so only standard
    // dishes are checked against it.
    if (saved.menuType === 'standard' && menu.size > 0) {
      const live = menu.get(saved.id);
      if (!live || live.isAvailable === false) continue;
      menuItem = live;
    }

    const size = line.size === 'large' && menuItem.prices?.large ? 'large' : 'standard';
    const allowedAddOns = new Map((menuItem.addOns || []).map((a) => [a.name, a]));
    const selectedAddOns = (Array.isArray(line.selectedAddOns) ? line.selectedAddOns : [])
      .filter((a) => a && typeof a.name === 'string')
      // Use the current price of an add-on that still exists; drop one that was removed.
      .map((a) => (menu.size > 0 && menuItem === menu.get(saved.id) ? allowedAddOns.get(a.name) : a))
      .filter((a): a is NonNullable<typeof a> => !!a && Number.isFinite(Number(a.price)));

    // Choices such as the bread are kept as saved; checkout shows a line whose choices no
    // longer match the menu and asks for it to be added again, and the server checks them.
    const selectedOptions = (Array.isArray(line.selectedOptions) ? line.selectedOptions : []).filter(
      (o) =>
        o && typeof o.choiceId === 'string' && typeof o.groupId === 'string' &&
        typeof o.choice === 'string' && typeof o.group === 'string' && Number.isFinite(Number(o.price))
    );

    const basePrice = size === 'large' ? (menuItem.prices?.large as number) : menuItem.prices?.standard || menuItem.price;
    const unitPrice =
      Number(basePrice) +
      selectedAddOns.reduce((sum, a) => sum + Number(a.price), 0) +
      selectedOptions.reduce((sum, o) => sum + Number(o.price), 0);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) continue;

    const qty = Math.min(quantity, MAX_QUANTITY);
    restored.push({
      id: line.id,
      menuItem,
      quantity: qty,
      size,
      selectedAddOns: selectedAddOns.length > 0 ? selectedAddOns : undefined,
      selectedOptions: selectedOptions.length > 0 ? selectedOptions : undefined,
      allergyNotes: typeof line.allergyNotes === 'string' ? line.allergyNotes.slice(0, 500) : undefined,
      targetDeliveryDate: line.targetDeliveryDate,
      unitPrice,
      totalPrice: qty * unitPrice,
    });
  }
  return restored;
}

/** The server's copy of the cart (v28 `saved_carts`), as the app received it. */
export type ServerCart =
  | { status: 'found'; items: unknown }
  | { status: 'none' }
  /** Not signed in to Supabase, offline, or the request failed. */
  | { status: 'unavailable' };

export interface CartSourceChoice {
  /** The saved cart to restore, in the device's string form (or null for none). */
  raw: string | null;
  /** True when the server should be sent this device's copy once it is restored. */
  pushToServer: boolean;
}

/**
 * Which copy of the cart follows the person: the device's or the server's.
 *
 * Every change is sent to the server as it happens, so the server's copy is normally the
 * newest and wins, including when it is empty because an order was placed on another device.
 * The device's copy wins only when the server cannot be reached, when the device's last
 * change never reached the server, or when the server has no copy yet (the first time
 * after this feature, which moves the cart a device already kept to the server).
 * What is chosen is still checked by restoreSavedCart.
 */
export function chooseCartSource(
  device: string | null,
  deviceUnsynced: boolean,
  server: ServerCart | null | undefined
): CartSourceChoice {
  // Anything not understood from the network is treated as no answer.
  if (!server || (server.status !== 'found' && server.status !== 'none')) return { raw: device, pushToServer: false };
  if (deviceUnsynced) return { raw: device, pushToServer: true };
  if (server.status === 'found') {
    return { raw: Array.isArray(server.items) ? JSON.stringify(server.items) : null, pushToServer: false };
  }
  return { raw: device, pushToServer: !!device };
}
