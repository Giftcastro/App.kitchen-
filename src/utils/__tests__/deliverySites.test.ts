import {
  customerSite,
  hasDeliveryChoice,
  isSiteDropoff,
  mapDbSites,
  siteDefaultDropoff,
  siteLabel,
  validateSitesForSave,
} from '../deliverySites';
import { INITIAL_CORPORATE_ACCOUNTS } from '../../data/mockData';
import { CorporateAccount } from '../../types';

const betway = INITIAL_CORPORATE_ACCOUNTS.find((c) => c.companyName === 'Betway') as CorporateAccount;
const ecogra = INITIAL_CORPORATE_ACCOUNTS.find((c) => c.companyName === 'eCOGRA') as CorporateAccount;

describe('client sites (client list, 28 Nov 2026)', () => {
  it('lists the four client companies with their real addresses', () => {
    const byName = Object.fromEntries(
      INITIAL_CORPORATE_ACCOUNTS.map((c) => [c.companyName, (c.sites || []).map((s) => s.streetAddress)])
    );
    expect(byName).toEqual({
      Betway: [
        '34 Melrose Boulevard, Melrose Arch',
        'Raging River Office Park, Block 3 Summit Place, 221 Garsfontein Road, Pretoria',
      ],
      eCOGRA: ['North Tower, 160 Jan Smuts Avenue, Rosebank'],
      TATA: ['TATA House, 39 Ferguson Road, Illovo'],
      'RCL Foods': ['15E Riley Road, Riley Road Office Park, Bedfordview'],
    });
  });

  it('gives Betway JHB two floors and every other site none', () => {
    const floors = INITIAL_CORPORATE_ACCOUNTS.flatMap((c) => (c.sites || []).map((s) => [s.locationName, s.floors]));
    expect(floors).toEqual([
      ['Betway JHB', ['1st Floor Delivery', '3rd Floor Delivery']],
      ['Betway PTA', []],
      ['eCOGRA Rosebank', []],
      ['TATA Illovo', []],
      ['RCL Bedfordview', []],
    ]);
  });
});

describe('delivery site helpers', () => {
  const [jhb, pta] = betway.sites!;

  it('labels a site the way the database accepts it', () => {
    expect(siteLabel(jhb)).toBe('Betway JHB • Melrose Arch');
    expect(siteLabel({ locationName: 'TATA House', buildingName: 'TATA House' })).toBe('TATA House');
  });

  it('uses the floors as drop-offs, or the site itself when it has none', () => {
    expect(siteDefaultDropoff(jhb)).toBe('1st Floor Delivery');
    expect(siteDefaultDropoff(pta)).toBe('Betway PTA');
    expect(isSiteDropoff(jhb, '3rd Floor Delivery')).toBe(true);
    expect(isSiteDropoff(pta, '3rd Floor Delivery')).toBe(false);
  });

  it('finds the customer site by name or label, else the first site', () => {
    expect(customerSite(betway, 'Betway PTA')?.id).toBe(pta.id);
    expect(customerSite(betway, 'Betway PTA • Raging River Office Park')?.id).toBe(pta.id);
    expect(customerSite(betway, 'Somewhere else')?.id).toBe(jhb.id);
    expect(customerSite(undefined, 'x')).toBeUndefined();
  });

  it('offers a choice only when there is something to choose', () => {
    expect(hasDeliveryChoice(betway)).toBe(true);
    expect(hasDeliveryChoice(ecogra)).toBe(false);
    expect(hasDeliveryChoice({ ...betway, sites: [pta] })).toBe(false);
  });

  it('orders floors and drops the old one-floor-per-site placeholder', () => {
    const sites = mapDbSites([
      {
        id: 'b', location_name: 'B', building_name: 'B', street_address: 'b st', created_at: '2026-02-01',
        dropoff_floors: [{ floor_label: 'B', is_default: true }],
      },
      {
        id: 'a', location_name: 'A', building_name: 'Tower', street_address: 'a st', created_at: '2026-01-01',
        dropoff_floors: [
          { floor_label: '3rd', sort_order: 2 },
          { floor_label: '1st', sort_order: 1, is_default: true },
        ],
      },
    ]);
    expect(sites.map((s) => [s.id, s.floors])).toEqual([
      ['a', ['1st', '3rd']],
      ['b', []],
    ]);
  });
});

describe('validateSitesForSave', () => {
  const site = { locationName: 'Betway JHB', buildingName: 'Melrose Arch', streetAddress: '34 Melrose Boulevard', floors: [' 1st ', ''] };

  it('trims and drops empty floors', () => {
    const result = validateSitesForSave([site]);
    expect('sites' in result && result.sites[0].floors).toEqual(['1st']);
  });

  it.each([
    [[], 'at least one'],
    [[{ ...site, streetAddress: ' ' }], 'name and a street address'],
    [[site, { ...site, locationName: 'betway jhb' }], 'Each needs its own name'],
    [[{ ...site, floors: ['1st', '1ST'] }], 'listed twice'],
  ])('refuses %j', (sites, message) => {
    const result = validateSitesForSave(sites as any);
    expect('error' in result && result.error).toContain(message);
  });
});
