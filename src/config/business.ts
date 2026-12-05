/**
 * Your Kitchen Co's registered details, as printed on tax invoices. Change them here only.
 * Source: VAT registration details supplied by the client, 19 Nov 2026.
 */
export const COMPANY = {
  legalName: 'Your Kitchen Co (Pty) Ltd',
  registrationNumber: '2010/003509/07',
  vatNumber: '4380254237',
  addressLines: ['Brooklyn Office Park Block D', '1109 Jan Shoba Street', 'Brooklyn, Pretoria, 0011'],
  website: 'https://yourkitchenco.co.za/',
} as const;

/** South African standard VAT rate. */
export const VAT_RATE = 0.15;

/**
 * Selling prices include VAT, so the VAT in an amount is amount × 15/115.
 * Returns the VAT portion and the amount before VAT, rounded to cents (they add up exactly).
 */
export function vatIncluded(totalInclVat: number): { vat: number; exclVat: number } {
  const cents = Math.round(totalInclVat * 100);
  const vatCents = Math.round((cents * VAT_RATE) / (1 + VAT_RATE));
  return { vat: vatCents / 100, exclVat: (cents - vatCents) / 100 };
}

export const COMPANY_ADDRESS_ONE_LINE = COMPANY.addressLines.join(', ');
