import { COMPANY, vatIncluded } from '../business';

describe('tax invoice details', () => {
  it('carries the registered company details', () => {
    expect(COMPANY.legalName).toBe('Your Kitchen Co (Pty) Ltd');
    expect(COMPANY.registrationNumber).toBe('2010/003509/07');
    expect(COMPANY.vatNumber).toBe('4380254237');
    expect(COMPANY.addressLines.join(', ')).toBe(
      'Brooklyn Office Park Block D, 1109 Jan Shoba Street, Brooklyn, Pretoria, 0011'
    );
  });

  it('works out the VAT inside a VAT-inclusive price (15/115)', () => {
    expect(vatIncluded(115)).toEqual({ vat: 15, exclVat: 100 });
    expect(vatIncluded(85)).toEqual({ vat: 11.09, exclVat: 73.91 });
    expect(vatIncluded(0)).toEqual({ vat: 0, exclVat: 0 });
  });

  it('always adds back up to the total, to the cent', () => {
    for (const total of [85, 170.5, 259.99, 1234.56, 0.01]) {
      const { vat, exclVat } = vatIncluded(total);
      expect(Math.round((vat + exclVat) * 100)).toBe(Math.round(total * 100));
    }
  });
});
