import { computeMealDiscounts, customerBenefits, describeDiscount, orderDiscountLines } from '../mealDiscounts';

// The same cases as supabase/audit/v21_local/20_v23_tests.sql, so app and checkout agree.
describe('computeMealDiscounts', () => {
  const company = { discountType: 'percentage' as const, discountValue: 10, mealSubsidyAmount: 20 };

  it('adds company discount, subsidy and personal discount', () => {
    const d = computeMealDiscounts(90, company, { discountType: 'percentage', discountValue: 5 });
    expect(d).toEqual({
      companyDiscountZar: 9,
      mealSubsidyZar: 20,
      personalDiscountZar: 4.5,
      totalDiscountZar: 33.5,
      mealsAfterDiscountsZar: 56.5,
    });
  });

  it('works out a personal % on the full meal price, not what is left', () => {
    expect(computeMealDiscounts(200, { discountType: 'percentage', discountValue: 10 }, { discountType: 'percentage', discountValue: 5 }).personalDiscountZar).toBe(10);
  });

  it('never takes the meals below R0', () => {
    const d = computeMealDiscounts(90, company, { discountType: 'fixed_zar', discountValue: 500 });
    expect(d.personalDiscountZar).toBe(61);
    expect(d.totalDiscountZar).toBe(90);
    expect(d.mealsAfterDiscountsZar).toBe(0);
  });

  it('caps the subsidy at what is left after the company discount', () => {
    const d = computeMealDiscounts(50, { discountType: 'fixed_zar', discountValue: 40, mealSubsidyAmount: 30 });
    expect(d.companyDiscountZar).toBe(40);
    expect(d.mealSubsidyZar).toBe(10);
    expect(d.mealsAfterDiscountsZar).toBe(0);
  });

  it('is zero with no company or personal discount', () => {
    expect(computeMealDiscounts(85, null, null).totalDiscountZar).toBe(0);
    expect(computeMealDiscounts(85, { discountValue: 0 }, null).totalDiscountZar).toBe(0);
  });

  it('rounds to the cent as the server does', () => {
    const d = computeMealDiscounts(33.33, { discountType: 'percentage', discountValue: 15 });
    expect(d.companyDiscountZar).toBe(5);
  });
});

describe('customerBenefits', () => {
  it('lists nothing when the company gives nothing', () => {
    expect(customerBenefits({ discountType: 'percentage', discountValue: 0, mealSubsidyAmount: 0 }, null)).toEqual([]);
    expect(customerBenefits(null, null)).toEqual([]);
  });

  it('lists the company discount, subsidy and personal discount', () => {
    const b = customerBenefits(
      { discountType: 'percentage', discountValue: 10, mealSubsidyAmount: 25 },
      { discountType: 'fixed_zar', discountValue: 15 }
    );
    expect(b.map((x) => x.label)).toEqual(['Company Meal Discount', 'Company Meal Subsidy', 'Your Personal Discount']);
    expect(b[0].detail).toBe('10% off the meals in each order');
    expect(b[1].detail).toBe('R25 towards the meals in each order');
    expect(b[2].detail).toBe('An extra R15 off the meals in each order');
  });

  it('shows a personal discount even when the company has none', () => {
    expect(customerBenefits({ discountValue: 0 }, { discountType: 'percentage', discountValue: 5 }).map((x) => x.label)).toEqual([
      'Your Personal Discount',
    ]);
  });

  it('describes Rand amounts with cents only when needed', () => {
    expect(describeDiscount('fixed_zar', 12.5)).toBe('R12.50 off the meals in each order');
  });
});

describe('orderDiscountLines', () => {
  it('shows each reduction on a v23 order', () => {
    expect(
      orderDiscountLines({
        discountType: 'percentage', discountValue: 10, discountZar: 33.5,
        companyDiscountZar: 9, mealSubsidyZar: 20, personalDiscountType: 'percentage', personalDiscountValue: 5, personalDiscountZar: 4.5,
      })
    ).toEqual([
      { label: 'Company Discount (10%)', amount: 9 },
      { label: 'Company Meal Subsidy', amount: 20 },
      { label: 'Personal Discount (5%)', amount: 4.5 },
    ]);
  });

  it('leaves out reductions that were not given', () => {
    expect(orderDiscountLines({ discountType: 'percentage', discountValue: 0, discountZar: 0, companyDiscountZar: 0, mealSubsidyZar: 0, personalDiscountZar: 0 })).toEqual([]);
  });

  it('shows an older order as one company discount line', () => {
    expect(orderDiscountLines({ discountType: 'fixed_zar', discountValue: 20, discountZar: 20 })).toEqual([
      { label: 'Company Discount (R20)', amount: 20 },
    ]);
  });
});
