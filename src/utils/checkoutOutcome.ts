/**
 * What to do with the server's answer to "start checkout".
 *
 * - 'confirmed': discounts covered the whole checkout (R 0). The server has already confirmed
 *   the orders (v28); there is nothing to pay and PayFast must not be opened.
 * - 'payfast': open the PayFast page. Only a genuine PayFast address is ever accepted.
 * - 'invalid': anything else. Nothing is opened.
 *
 * The answer may differ from what the screen expected: a discount changed since the cart was
 * priced on the device, for example. The server's answer always wins.
 */
export type CheckoutNextStep = 'confirmed' | 'payfast' | 'invalid';

export const PAYFAST_PROCESS_URL = /^https:\/\/(www|sandbox)\.payfast\.co\.za\/eng\/process\?/;

export function checkoutNextStep(checkout: {
  amount?: unknown;
  covered?: unknown;
  redirectUrl?: unknown;
}): CheckoutNextStep {
  if (checkout.covered === true) {
    return Number(checkout.amount) === 0 ? 'confirmed' : 'invalid';
  }
  if (typeof checkout.redirectUrl === 'string' && PAYFAST_PROCESS_URL.test(checkout.redirectUrl)) {
    return 'payfast';
  }
  return 'invalid';
}

/** True when the cart's own total is R 0: the screen offers "Confirm order" instead of payment. */
export const isFullyCovered = (totalZar: number, itemCount: number): boolean =>
  itemCount > 0 && Math.round(totalZar * 100) === 0;
