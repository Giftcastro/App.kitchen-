// How the meals in one day's order are reduced. Mirrors create_checkout (migration v23)
// exactly, so the basket shows what checkout charges. The server is the one that charges.
//
// In this order, each capped at what is left of the meals:
//   1. company discount: % of the meals, or Rands off the meals
//   2. company meal subsidy: Rands off the meals
//   3. the person's own discount: % of the meals, or Rands, on top of the company's
// A percentage is always of the full meal price, so 10% + 5% = 15% off.
// The delivery fee is never reduced.

export type DiscountType = 'percentage' | 'fixed_zar';

export interface CompanyDiscountTerms {
  discountType?: DiscountType;
  discountValue?: number;
  discountPercentage?: number; // older records
  mealSubsidyAmount?: number;
}

export interface PersonalDiscountTerms {
  discountType: DiscountType;
  discountValue: number;
}

export interface MealDiscounts {
  companyDiscountZar: number;
  mealSubsidyZar: number;
  personalDiscountZar: number;
  /** All three together: what comes off the meals. */
  totalDiscountZar: number;
  mealsAfterDiscountsZar: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const nonNegative = (n: number | undefined) => (Number.isFinite(n) && (n as number) > 0 ? (n as number) : 0);

export function companyDiscountValue(company?: CompanyDiscountTerms | null): number {
  if (!company) return 0;
  return nonNegative(company.discountValue !== undefined ? company.discountValue : company.discountPercentage);
}

export function computeMealDiscounts(
  mealsSubtotalZar: number,
  company?: CompanyDiscountTerms | null,
  personal?: PersonalDiscountTerms | null
): MealDiscounts {
  const subtotal = cents(nonNegative(mealsSubtotalZar));

  const companyValue = companyDiscountValue(company);
  const companyDiscountZar =
    company?.discountType === 'fixed_zar'
      ? cents(Math.min(subtotal, companyValue))
      : cents((subtotal * Math.min(companyValue, 100)) / 100);

  let left = cents(subtotal - companyDiscountZar);
  const mealSubsidyZar = Math.min(cents(nonNegative(company?.mealSubsidyAmount)), left);
  left = cents(left - mealSubsidyZar);

  let personalDiscountZar = 0;
  if (personal) {
    const value = nonNegative(personal.discountValue);
    personalDiscountZar =
      personal.discountType === 'fixed_zar'
        ? Math.min(cents(value), left)
        : Math.min(cents((subtotal * Math.min(value, 100)) / 100), left);
  }

  const totalDiscountZar = cents(companyDiscountZar + mealSubsidyZar + personalDiscountZar);
  return {
    companyDiscountZar,
    mealSubsidyZar,
    personalDiscountZar,
    totalDiscountZar,
    mealsAfterDiscountsZar: cents(Math.max(0, subtotal - totalDiscountZar)),
  };
}

const rands = (n: number) => `R${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** "10% off the meals in each order" / "R25 off the meals in each order". */
export function describeDiscount(type: DiscountType | undefined, value: number): string {
  return type === 'fixed_zar' ? `${rands(value)} off the meals in each order` : `${value}% off the meals in each order`;
}

/** Short form for badges and invoice lines: "10%" / "R25". */
export function shortDiscount(type: DiscountType | undefined, value: number): string {
  return type === 'fixed_zar' ? rands(value) : `${value}%`;
}

/** The benefits a customer has, for their profile. Empty when they have none. */
export function customerBenefits(
  company?: CompanyDiscountTerms | null,
  personal?: PersonalDiscountTerms | null
): { label: string; detail: string }[] {
  const out: { label: string; detail: string }[] = [];
  const companyValue = companyDiscountValue(company);
  if (companyValue > 0) {
    out.push({ label: 'Company Meal Discount', detail: describeDiscount(company?.discountType, companyValue) });
  }
  const subsidy = nonNegative(company?.mealSubsidyAmount);
  if (subsidy > 0) {
    out.push({ label: 'Company Meal Subsidy', detail: `${rands(subsidy)} towards the meals in each order` });
  }
  if (personal && nonNegative(personal.discountValue) > 0) {
    out.push({
      label: 'Your Personal Discount',
      detail: `An extra ${describeDiscount(personal.discountType, personal.discountValue)}`,
    });
  }
  return out;
}

export interface OrderDiscountFields {
  discountType?: DiscountType;
  discountValue?: number;
  discountZar?: number;
  companyDiscountZar?: number;
  mealSubsidyZar?: number;
  personalDiscountType?: DiscountType;
  personalDiscountValue?: number;
  personalDiscountZar?: number;
}

/**
 * The discount lines for a tax invoice, from what was stored on the order. Orders placed
 * before v23 kept one combined amount, shown as the company discount.
 */
export function orderDiscountLines(order: OrderDiscountFields): { label: string; amount: number }[] {
  const companyLabel = (order.discountValue ?? 0) > 0
    ? `Company Discount (${shortDiscount(order.discountType, order.discountValue as number)})`
    : 'Company Discount';
  const hasBreakdown =
    order.companyDiscountZar !== undefined || order.mealSubsidyZar !== undefined || order.personalDiscountZar !== undefined;
  if (!hasBreakdown) {
    return (order.discountZar ?? 0) > 0 ? [{ label: companyLabel, amount: order.discountZar as number }] : [];
  }
  const lines = [
    { label: companyLabel, amount: order.companyDiscountZar ?? 0 },
    { label: 'Company Meal Subsidy', amount: order.mealSubsidyZar ?? 0 },
    {
      label:
        order.personalDiscountType && (order.personalDiscountValue ?? 0) > 0
          ? `Personal Discount (${shortDiscount(order.personalDiscountType, order.personalDiscountValue as number)})`
          : 'Personal Discount',
      amount: order.personalDiscountZar ?? 0,
    },
  ];
  return lines.filter((l) => l.amount > 0);
}
