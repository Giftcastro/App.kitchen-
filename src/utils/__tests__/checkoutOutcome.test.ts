import { checkoutNextStep, isFullyCovered } from '../checkoutOutcome';

describe('checkoutNextStep', () => {
  it('a covered R 0 checkout is already confirmed, and PayFast is not opened', () => {
    expect(checkoutNextStep({ covered: true, amount: 0, intentId: 'i' } as never)).toBe('confirmed');
  });

  it('covered with an amount above R 0 is never trusted', () => {
    expect(checkoutNextStep({ covered: true, amount: 12.5 })).toBe('invalid');
    expect(checkoutNextStep({ covered: true })).toBe('invalid');
  });

  it('a PayFast live or sandbox address opens PayFast', () => {
    expect(checkoutNextStep({ amount: 90, redirectUrl: 'https://www.payfast.co.za/eng/process?a=1' })).toBe('payfast');
    expect(checkoutNextStep({ amount: 90, redirectUrl: 'https://sandbox.payfast.co.za/eng/process?a=1' })).toBe('payfast');
  });

  it('any other address, or none, is refused', () => {
    expect(checkoutNextStep({ amount: 90, redirectUrl: 'https://payfast.co.za.evil.example/eng/process?a=1' })).toBe('invalid');
    expect(checkoutNextStep({ amount: 90, redirectUrl: 'http://www.payfast.co.za/eng/process?a=1' })).toBe('invalid');
    expect(checkoutNextStep({ amount: 90 })).toBe('invalid');
    expect(checkoutNextStep({ covered: 'true', amount: 0 })).toBe('invalid');
  });

  it('when the screen expected R 0 but the server asks for payment, the server wins', () => {
    expect(checkoutNextStep({ amount: 15, redirectUrl: 'https://www.payfast.co.za/eng/process?x' })).toBe('payfast');
  });
});

describe('isFullyCovered', () => {
  it('is true only for a non-empty cart that totals R 0', () => {
    expect(isFullyCovered(0, 2)).toBe(true);
    expect(isFullyCovered(0.001, 1)).toBe(true);
    expect(isFullyCovered(0.01, 1)).toBe(false);
    expect(isFullyCovered(0, 0)).toBe(false);
  });
});
