import { createHash } from 'node:crypto';
import { buildQuery, parseForm, pfEncode, signPairs, verifySignature, Pair } from './payfast';

const fields: Pair[] = [
  ['merchant_id', '10000100'],
  ['amount_gross', '180.00'],
  ['item_name', "Chef's Lunch & More"],
];

describe('PayFast signature helpers', () => {
  it('encodes the way PHP urlencode does', () => {
    expect(pfEncode("a b'c~d(e)")).toBe('a+b%27c%7Ed%28e%29');
  });

  it('signs fields in sent order with the passphrase appended', () => {
    const expected = createHash('md5')
      .update('merchant_id=10000100&amount_gross=180.00&item_name=Chef%27s+Lunch+%26+More&passphrase=my+secret')
      .digest('hex');
    expect(signPairs(fields, 'my secret')).toBe(expected);
  });

  it('accepts a correctly signed notification after a form round trip', () => {
    const raw = `${buildQuery(fields)}&signature=${signPairs(fields, 'pw')}`;
    expect(verifySignature(parseForm(raw), 'pw')).toBe(true);
  });

  it('accepts a real-shaped ITN whose signature covers empty fields', () => {
    const itn: Pair[] = [
      ['m_payment_id', 'abc'],
      ['pf_payment_id', '123'],
      ['payment_status', 'COMPLETE'],
      ['item_name', 'Lunch'],
      ['name_first', 'Tam'],
      ['name_last', ''],
      ['custom_str1', ''],
      ['amount_gross', '180.00'],
      ['merchant_id', '10000100'],
    ];
    const base = 'm_payment_id=abc&pf_payment_id=123&payment_status=COMPLETE&item_name=Lunch&name_first=Tam&name_last=&custom_str1=&amount_gross=180.00&merchant_id=10000100';
    const sig = createHash('md5').update(`${base}&passphrase=pw`).digest('hex');
    const raw = `${base}&signature=${sig}`;
    expect(verifySignature(parseForm(raw), 'pw')).toBe(true);
    expect(verifySignature(parseForm(raw), 'wrong')).toBe(false);
  });

  it('rejects a changed amount', () => {
    const raw = `${buildQuery(fields)}&signature=${signPairs(fields, 'pw')}`;
    const tampered = raw.replace('180.00', '1.00');
    expect(verifySignature(parseForm(tampered), 'pw')).toBe(false);
  });

  it('rejects the wrong passphrase and a missing signature', () => {
    const raw = `${buildQuery(fields)}&signature=${signPairs(fields, 'pw')}`;
    expect(verifySignature(parseForm(raw), 'other')).toBe(false);
    expect(verifySignature(fields, 'pw')).toBe(false);
  });
});

describe('PayFast environment flag', () => {
  const { isSandbox } = require('./payfast');
  it('treats unset or "true" as sandbox', () => {
    expect(isSandbox(undefined)).toBe(true);
    expect(isSandbox('true')).toBe(true);
  });
  it('accepts the usual ways of writing false as live', () => {
    ['false', 'False', ' FALSE ', '0', 'no', 'live'].forEach((v) => expect(isSandbox(v)).toBe(false));
  });
});
