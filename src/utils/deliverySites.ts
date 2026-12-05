import { CorporateAccount, DeliverySite } from '../types';

/**
 * Delivery sites and drop-off floors (migration v29). The database holds the one true copy:
 * admins edit it, customers only choose among it, and the database checks every choice
 * (the floor must belong to the customer's own site). These helpers only present it.
 */

/** The label customers see and the database accepts: "Name" or "Name • Building". */
export function siteLabel(site: Pick<DeliverySite, 'locationName' | 'buildingName'>): string {
  const building = (site.buildingName || '').trim();
  const name = (site.locationName || '').trim();
  const distinct = building && building !== 'Main Campus' && !name.includes(building);
  return distinct ? `${name} • ${building}` : name;
}

/** Where a meal can be left at the site: its floors, or the site itself when it has none. */
export function siteDropoffs(site: DeliverySite): string[] {
  return site.floors.length > 0 ? site.floors : [site.locationName];
}

export function siteDefaultDropoff(site: DeliverySite): string {
  return siteDropoffs(site)[0];
}

export function isSiteDropoff(site: DeliverySite, label?: string): boolean {
  return !!label && siteDropoffs(site).includes(label);
}

/** The customer's current site: by the stored site name, else the company's first site. */
export function customerSite(
  company: CorporateAccount | undefined,
  locationName?: string
): DeliverySite | undefined {
  const sites = company?.sites || [];
  const name = (locationName || '').trim();
  return (
    sites.find((s) => s.locationName === name || siteLabel(s) === name) ||
    sites[0]
  );
}

/** True when a customer of this company has anything to choose (a second site or floor). */
export function hasDeliveryChoice(company: CorporateAccount | undefined): boolean {
  const sites = company?.sites || [];
  return sites.length > 1 || sites.some((s) => s.floors.length > 1);
}

/** Maps delivery_locations rows (with nested dropoff_floors) to sites, floors in order. */
export function mapDbSites(rows: any[] | null | undefined): DeliverySite[] {
  return [...(rows || [])]
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
    .map((l: any) => ({
      id: l.id,
      locationName: l.location_name || '',
      buildingName: l.building_name || '',
      streetAddress: l.street_address || '',
      city: l.city || '',
      floors: [...(l.dropoff_floors || [])]
        .sort(
          (a: any, b: any) =>
            (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
            Number(!!b.is_default) - Number(!!a.is_default) ||
            String(a.created_at || '').localeCompare(String(b.created_at || ''))
        )
        .map((f: any) => String(f.floor_label || '').trim())
        // Before v29 every site had one "floor" named after the site itself: that is no choice.
        .filter((label: string, i: number, all: string[]) => label && all.indexOf(label) === i && label !== l.location_name),
    }));
}

/** Clean, checked input for admin_save_company_sites. Returns an error message or the sites. */
export function validateSitesForSave(
  sites: { id?: string; locationName: string; buildingName: string; streetAddress: string; city?: string; floors: string[] }[]
): { error: string } | { sites: typeof sites } {
  const clean = sites.map((s) => ({
    ...s,
    locationName: s.locationName.trim(),
    buildingName: s.buildingName.trim(),
    streetAddress: s.streetAddress.trim(),
    city: (s.city || '').trim(),
    floors: s.floors.map((f) => f.trim()).filter(Boolean),
  }));
  if (clean.length === 0) return { error: 'A company needs at least one delivery site.' };
  if (clean.length > 20) return { error: 'A company can have up to 20 delivery sites.' };
  const names = new Set<string>();
  for (const s of clean) {
    if (!s.locationName || !s.streetAddress) return { error: 'Every site needs a name and a street address.' };
    if (s.locationName.length > 80 || s.buildingName.length > 120 || s.streetAddress.length > 240) {
      return { error: `A name or address at ${s.locationName} is too long.` };
    }
    const key = s.locationName.toLowerCase();
    if (names.has(key)) return { error: `Two sites are called ${s.locationName}. Each needs its own name.` };
    names.add(key);
    if (s.floors.length > 30) return { error: `${s.locationName} can have up to 30 floors.` };
    const floorKeys = s.floors.map((f) => f.toLowerCase());
    if (new Set(floorKeys).size !== floorKeys.length) return { error: `A floor at ${s.locationName} is listed twice.` };
    if (s.floors.some((f) => f.length > 80)) return { error: `A floor name at ${s.locationName} is too long.` };
  }
  return { sites: clean };
}
