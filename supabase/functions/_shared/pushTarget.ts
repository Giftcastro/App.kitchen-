// Where tapping a notification takes the customer. Mirrors src/utils/kitchenMessages.ts
// (pushTargetUrl), which the app and its service worker read back.
export interface PushTargetData {
  messageId?: string;
  orderId?: string;
  deliveryDate?: string;
}

/** Order messages open that order in Orders; anything else opens the message itself. */
export function pushTargetUrl(data: PushTargetData): string {
  if (data.orderId) return `/orders?order=${encodeURIComponent(data.orderId)}`;
  if (data.deliveryDate) return `/orders?date=${encodeURIComponent(data.deliveryDate)}`;
  if (data.messageId) return `/messages?message=${encodeURIComponent(data.messageId)}`;
  return '/messages';
}
