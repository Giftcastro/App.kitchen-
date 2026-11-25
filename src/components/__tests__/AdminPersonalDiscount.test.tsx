import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import { AdminUsersTab } from '../admin/AdminUsersTab';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-blur', () => ({ BlurView: 'BlurView' }));
jest.mock('../../theme/ThemeContext', () => {
  const { darkColors } = require('../../theme');
  return { useTheme: () => ({ theme: darkColors, themeMode: 'dark', isDark: true }) };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'admin-1', role: 'admin', email: 'a@ykc.co.za' } }),
}));
jest.mock('../../context/CartContext', () => ({
  useCart: () => ({
    corporateAccounts: [
      { id: 'co-1', companyName: 'TestCo', locations: ['F1'] },
      { id: 'co-2', companyName: 'NewCo', locations: ['Tower B'] },
    ],
  }),
}));
jest.mock('../../utils/authSecurity', () => ({ copyToClipboard: jest.fn() }));

const mockSet = jest.fn();
const mockRemove = jest.fn();
const mockSites = jest.fn();
const mockMove = jest.fn();
jest.mock('../../services/supabaseDataService', () => ({
  fetchAdminUsersFromDb: jest.fn(async () => [
    { id: 'cust-1', fullName: 'Tamryn Test', email: 't@testco.co.za', role: 'user', companyName: 'TestCo', companyId: 'co-1', deliveryLocationId: 'site-1', locationName: 'F1', deliveryFloor: 'F1', isActive: true, joinedDate: '2026-11-01' },
    { id: 'chef-1', fullName: 'Kitchen Person', email: 'k@ykc.co.za', role: 'chef', companyName: 'Kitchen', deliveryFloor: '', isActive: true, joinedDate: '2026-11-01' },
  ]),
  fetchStaffInvitesFromDb: jest.fn(async () => []),
  createStaffInviteInDb: jest.fn(),
  revokeStaffInviteInDb: jest.fn(),
  adminUpdateUserRoleInDb: jest.fn(),
  adminToggleUserSuspendInDb: jest.fn(),
  adminDeleteUserFromDb: jest.fn(),
  adminFetchPersonalDiscountsFromDb: jest.fn(async () => ({})),
  adminSetPersonalDiscountInDb: (...args: unknown[]) => mockSet(...args),
  adminRemovePersonalDiscountInDb: (...args: unknown[]) => mockRemove(...args),
  adminFetchCompanySitesFromDb: (...args: unknown[]) => mockSites(...args),
  adminMoveCustomerInDb: (...args: unknown[]) => mockMove(...args),
}));

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function renderTab() {
  let component: renderer.ReactTestRenderer | undefined;
  await act(async () => {
    component = renderer.create(<AdminUsersTab />);
  });
  await flush();
  return component!.root;
}

const textOf = (node: renderer.ReactTestInstance): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

// On a cold Jest cache (every CI run) the first render compiles most of React Native: 13s alone,
// up to ~50s with 8 workers compiling at once. Do it once here, outside any single test's timeout.
beforeAll(async () => {
  const warm = await renderTab();
  expect(warm).toBeTruthy();
}, 180000);

describe('Personal discounts in Admin > Users', () => {
  beforeEach(() => {
    mockSet.mockReset();
    mockRemove.mockReset();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  async function openEditorFor(root: renderer.ReactTestInstance, name: string, id: string) {
    const header = root.findAll((n) => n.props.onPress && textOf(n).includes(name))[0];
    await act(async () => header.props.onPress());
    await act(async () => root.findByProps({ testID: `personal-discount-btn-${id}` }).props.onPress());
  }

  it('offers a personal discount for customers only, not kitchen staff', async () => {
    const root = await renderTab();
    const chefHeader = root.findAll((n) => n.props.onPress && textOf(n).includes('Kitchen Person'))[0];
    await act(async () => chefHeader.props.onPress());
    expect(root.findAllByProps({ testID: 'personal-discount-btn-chef-1' })).toHaveLength(0);
  });

  it('refuses a percentage over 100 without saving', async () => {
    const root = await renderTab();
    await openEditorFor(root, 'Tamryn Test', 'cust-1');
    await act(async () => root.findByProps({ testID: 'personal-discount-value' }).props.onChangeText('150'));
    await act(async () => root.findByProps({ testID: 'personal-discount-save' }).props.onPress());
    expect(mockSet).not.toHaveBeenCalled();
    expect(textOf(root.findByProps({ testID: 'personal-discount-error' }))).toMatch(/up to 100/);
  });

  it('saves a Rand discount and shows it on the customer', async () => {
    mockSet.mockResolvedValue({ ok: true, discount: { userId: 'cust-1', discountType: 'fixed_zar', discountValue: 15 } });
    const root = await renderTab();
    await openEditorFor(root, 'Tamryn Test', 'cust-1');
    await act(async () => root.findByProps({ testID: 'personal-discount-type-fixed_zar' }).props.onPress());
    await act(async () => root.findByProps({ testID: 'personal-discount-value' }).props.onChangeText('R15'));
    await act(async () => root.findByProps({ testID: 'personal-discount-save' }).props.onPress());
    expect(mockSet).toHaveBeenCalledWith('cust-1', 'fixed_zar', 15, '');
    expect(textOf(root.findByProps({ testID: 'personal-discount-cust-1' }))).toContain('an extra R15 off the meals in each order');
  });

  it('shows the database message when a save is refused', async () => {
    mockSet.mockResolvedValue({ ok: false, message: 'new row violates row-level security policy' });
    const root = await renderTab();
    await openEditorFor(root, 'Tamryn Test', 'cust-1');
    await act(async () => root.findByProps({ testID: 'personal-discount-value' }).props.onChangeText('5'));
    await act(async () => root.findByProps({ testID: 'personal-discount-save' }).props.onPress());
    expect(textOf(root.findByProps({ testID: 'personal-discount-error' }))).toContain('row-level security');
  });
});

describe('Change Company in Admin > Users', () => {
  beforeEach(() => {
    mockSites.mockReset();
    mockMove.mockReset();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  async function openMove(root: renderer.ReactTestInstance) {
    const header = root.findAll((n) => n.props.onPress && textOf(n).includes('Tamryn Test'))[0];
    await act(async () => header.props.onPress());
    await act(async () => root.findByProps({ testID: 'change-company-btn-cust-1' }).props.onPress());
  }

  it('is offered for customers only', async () => {
    const root = await renderTab();
    const chefHeader = root.findAll((n) => n.props.onPress && textOf(n).includes('Kitchen Person'))[0];
    await act(async () => chefHeader.props.onPress());
    expect(root.findAllByProps({ testID: 'change-company-btn-chef-1' })).toHaveLength(0);
  });

  it('moves a customer to the chosen company and site, and shows it on their card', async () => {
    mockSites.mockResolvedValue([{ id: 'site-9', locationName: 'Tower B', buildingName: 'B Building' }]);
    mockMove.mockResolvedValue({ ok: true, result: { companyName: 'NewCo', locationName: 'Tower B', deliveryFloor: 'Floor 4', ordersStillBooked: 1 } });
    const root = await renderTab();
    await openMove(root);
    await act(async () => root.findByProps({ testID: 'move-company-co-2' }).props.onPress());
    expect(mockSites).toHaveBeenCalledWith('co-2');
    // A company with one site has it picked already.
    await act(async () => root.findByProps({ testID: 'move-save' }).props.onPress());
    expect(mockMove).toHaveBeenCalledWith('cust-1', 'co-2', 'site-9');
    const message = (Alert.alert as jest.Mock).mock.calls.pop();
    expect(message[0]).toBe('Customer Moved');
    expect(message[1]).toContain('1 order(s) already placed are still delivered as booked');
    expect(root.findAll((n) => textOf(n).includes('NewCo')).length).toBeGreaterThan(0);
  });

  it('cannot save before a site is chosen, and shows a refusal from the database', async () => {
    mockSites.mockResolvedValue([
      { id: 'site-8', locationName: 'Tower A', buildingName: '' },
      { id: 'site-9', locationName: 'Tower B', buildingName: '' },
    ]);
    mockMove.mockResolvedValue({ ok: false, message: 'Only admins can move a customer to another company' });
    const root = await renderTab();
    await openMove(root);
    await act(async () => root.findByProps({ testID: 'move-company-co-2' }).props.onPress());
    expect(root.findByProps({ testID: 'move-save' }).props.disabled).toBe(true);
    await act(async () => root.findByProps({ testID: 'move-site-site-8' }).props.onPress());
    await act(async () => root.findByProps({ testID: 'move-save' }).props.onPress());
    expect(textOf(root.findByProps({ testID: 'move-error' }))).toContain('Only admins');
  });
});
