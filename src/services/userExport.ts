/**
 * Admin-only export of the customers registered at each company, so the company can
 * confirm who is entitled to order (and to its discount or subsidy). Holds personal
 * information: name, surname, telephone and email. Nothing else is included.
 * Only customers who finished sign-up (chose a company) are listed. Staff accounts and
 * deleted (anonymised) accounts are not.
 */
import { XlsxWriter, XLSX_STYLE, shareXlsx } from './export';

export interface ExportableUser {
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: string;
  companyName: string;
  hasCompany?: boolean;
  locationName?: string;
  isActive: boolean;
  joinedDate: string;
}

export interface CompanyUserRow {
  company: string;
  firstName: string;
  surname: string;
  phone: string;
  email: string;
  site: string;
  status: 'Active' | 'Suspended';
  joined: string;
}

/** "Thandi van der Merwe" -> first name "Thandi", surname "van der Merwe". */
export function splitName(fullName: string): { firstName: string; surname: string } {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', surname: '' };
  return { firstName: parts[0], surname: parts.slice(1).join(' ') };
}

/** Customers grouped by company (A-Z), each list sorted by surname then first name. */
export function buildCompanyUserRows(users: ExportableUser[], company: string | 'All'): Map<string, CompanyUserRow[]> {
  const byCompany = new Map<string, CompanyUserRow[]>();
  const customers = users.filter(
    (u) =>
      (u.role === 'user' || u.role === 'customer') &&
      u.hasCompany !== false &&
      Boolean(u.email) &&
      (company === 'All' || u.companyName === company)
  );
  for (const u of customers) {
    const { firstName, surname } = splitName(u.fullName);
    const row: CompanyUserRow = {
      company: u.companyName,
      firstName,
      surname,
      phone: (u.phoneNumber || '').trim(),
      email: u.email.trim().toLowerCase(),
      site: u.locationName || '',
      status: u.isActive ? 'Active' : 'Suspended',
      joined: (u.joinedDate || '').slice(0, 10),
    };
    const list = byCompany.get(u.companyName) ?? [];
    list.push(row);
    byCompany.set(u.companyName, list);
  }
  const sorted = new Map([...byCompany.entries()].sort(([a], [b]) => a.localeCompare(b)));
  for (const list of sorted.values()) {
    list.sort((a, b) => a.surname.localeCompare(b.surname) || a.firstName.localeCompare(b.firstName));
  }
  return sorted;
}

/** Excel sheet names: at most 31 characters, none of : \ / ? * [ ], unique. */
export function sheetName(company: string, used: Set<string>): string {
  const base = company.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Company';
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) {
    const suffix = ` (${i})`;
    name = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(name.toLowerCase());
  return name;
}

/** Builds the workbook: one sheet per company. */
export function buildCompanyUsersWorkbook(groups: Map<string, CompanyUserRow[]>, today: string): XlsxWriter {
  const xlsx = new XlsxWriter();
  const used = new Set<string>();
  for (const [company, rows] of groups) {
    const sheet = xlsx.addSheet(sheetName(company, used));
    sheet.widths(18, 22, 18, 32, 28, 11, 12);
    sheet.styledRow([{ value: `${company}: registered users`, style: XLSX_STYLE.TITLE_XL }]);
    sheet.styledRow([
      {
        value: `${rows.length} people, exported ${today}. Confidential: personal information, for verifying employees only.`,
        style: XLSX_STYLE.SUBTITLE_GREY,
      },
    ]);
    sheet.blank();
    sheet.header('Name', 'Surname', 'Telephone', 'Email', 'Delivery site', 'Status', 'Joined');
    for (const r of rows) sheet.row(r.firstName, r.surname, r.phone, r.email, r.site, r.status, r.joined);
  }
  return xlsx;
}

export async function exportCompanyUsers(users: ExportableUser[], company: string | 'All'): Promise<number> {
  const groups = buildCompanyUserRows(users, company);
  const count = [...groups.values()].reduce((n, rows) => n + rows.length, 0);
  if (count === 0) return 0;
  const today = new Date().toISOString().slice(0, 10);
  const label = company === 'All' ? 'All_Companies' : company.replace(/[^A-Za-z0-9]+/g, '_');
  await shareXlsx(`YKC_Users_${label}_${today}`, buildCompanyUsersWorkbook(groups, today), 'Registered users');
  return count;
}
