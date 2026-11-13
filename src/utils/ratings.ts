/**
 * Order rating rules. The database enforces the same rules (guard_order_rating, migration v17):
 * - only delivered orders, within 14 days of the delivery date;
 * - 1 to 3 stars need a comment, 4 or 5 stars can be sent straight away;
 * - a rating is sent once and cannot be changed.
 */

import { OrderHistoryItem } from '../types';
import { formatDateISO, getNowInSAST } from './sastTime';

export const RATING_WINDOW_DAYS = 14;
const COMMENT_REQUIRED_UP_TO = 3;

export type RatingState = 'not_eligible' | 'open' | 'closed' | 'rated';

type RateableOrder = Pick<OrderHistoryItem, 'status' | 'targetDeliveryDate' | 'rating'>;

const DAY_MS = 86400000;
const dayIndex = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

/** Last day (YYYY-MM-DD) a delivered order can be rated. */
export function ratingDeadline(deliveryDate: string): string {
  return new Date((dayIndex(deliveryDate) + RATING_WINDOW_DAYS) * DAY_MS).toISOString().slice(0, 10);
}

export function ratingState(order: RateableOrder, today: string = formatDateISO(getNowInSAST())): RatingState {
  if (order.rating?.rating) return 'rated';
  if (order.status !== 'delivered' || !order.targetDeliveryDate) return 'not_eligible';
  return today <= ratingDeadline(order.targetDeliveryDate) ? 'open' : 'closed';
}

export const ratingNeedsComment = (stars: number): boolean => stars >= 1 && stars <= COMMENT_REQUIRED_UP_TO;

/** Whether a rating can be sent as it stands. */
export const canSendRating = (stars: number, comment: string): boolean =>
  stars >= 1 && stars <= 5 && (!ratingNeedsComment(stars) || comment.trim().length > 0);
