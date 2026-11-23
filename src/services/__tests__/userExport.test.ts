import { buildCompanyUserRows, buildCompanyUsersWorkbook, sheetName, splitName, ExportableUser } from '../userExport';

const base = { isActive: true, joinedDate: '2026-11-01T08:00:00Z', hasCompany: true };
const users: ExportableUser[] = [
  { ...base, fullName: 'Thandi van der Merwe', email: 'Thandi@Ecogra.org', phoneNumber: '082 111 2222', role: 'user', companyName: 'eCOGRA', locationName: 'Kloof' },
  { ...base, fullName: 'Ahmed Maseko', email: 'ahmed@ecogra.org', role: 'user', companyName: 'eCOGRA', isActive: false },
  { ...base, fullName: 'Chef Sipho', email: 'sipho@ykc.co.za', role: 'chef', companyName: 'Kitchen Co Culinary Hub' },
  { ...base, fullName: 'Lerato Mokoena', email: 'lerato@acme.com', role: 'user', companyName: 'Acme' },
  { ...base, fullName: 'No Company', email: 'nc@x.com', role: 'user', companyName: 'Sign-up not finished', hasCompany: false },
];

describe('company user export', () => {
  it('splits names into first name and surname', () => {
    expect(splitName('Thandi van der Merwe')).toEqual({ firstName: 'Thandi', surname: 'van der Merwe' });
    expect(splitName('Cher')).toEqual({ firstName: 'Cher', surname: '' });
    expect(splitName('  ')).toEqual({ firstName: '', surname: '' });
  });

  it('lists only customers who finished sign-up, grouped by company A-Z and sorted by surname', () => {
    const groups = buildCompanyUserRows(users, 'All');
    expect([...groups.keys()]).toEqual(['Acme', 'eCOGRA']);
    const ecogra = groups.get('eCOGRA')!;
    expect(ecogra.map((r) => r.surname)).toEqual(['Maseko', 'van der Merwe']);
    expect(ecogra[0].status).toBe('Suspended');
    expect(ecogra[1]).toMatchObject({ phone: '082 111 2222', email: 'thandi@ecogra.org', site: 'Kloof', joined: '2026-11-01' });
  });

  it('limits the export to one company', () => {
    const groups = buildCompanyUserRows(users, 'Acme');
    expect([...groups.keys()]).toEqual(['Acme']);
  });

  it('makes valid, unique sheet names', () => {
    const used = new Set<string>();
    expect(sheetName('A/B: C [x]', used)).toBe('A B  C  x');
    const long = 'X'.repeat(40);
    expect(sheetName(long, used)).toHaveLength(31);
    expect(sheetName(long, used)).toBe('X'.repeat(27) + ' (2)');
  });

  it('builds a workbook', () => {
    const bytes = buildCompanyUsersWorkbook(buildCompanyUserRows(users, 'All'), '2026-11-23').build();
    expect(bytes.length).toBeGreaterThan(100);
  });
});
