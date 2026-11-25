import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { PayFastModal } from '../PayFastModal';
import { AdminStatusLogTab, periodStartIso } from '../admin/AdminStatusLogTab';
import {
  createPayFastCheckout,
  fetchOrderStatusLogFromDb,
  fetchPaymentIntentStatus,
} from '../../services/supabaseDataService';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(() => new Promise(() => {})),
  dismissAuthSession: jest.fn(),
}));
jest.mock('../../theme/ThemeContext', () => {
  const { darkColors } = require('../../theme');
  return { useTheme: () => ({ theme: darkColors, themeMode: 'dark', isDark: true }) };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'u1', companyName: 'TestCo', deliveryFloor: 'F1' } }),
}));
jest.mock('../../services/errorReporting', () => ({ reportError: jest.fn() }));
jest.mock('../../services/supabaseDataService', () => ({
  createPayFastCheckout: jest.fn(),
  fetchPaymentIntentStatus: jest.fn(),
  fetchOrderStatusLogFromDb: jest.fn(),
}));

const textOf = (node: renderer.ReactTestInstance | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

describe('checkout fully covered by discounts (v28)', () => {
  const renderModal = async (amountDue: number, onPaymentConfirmed = jest.fn()) => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PayFastModal
          visible
          onClose={jest.fn()}
          totalZarFormatted={'R ' + amountDue.toFixed(2)}
          amountDue={amountDue}
          itemCount={2}
          checkoutPayload={{ dates: [] }}
          onPaymentConfirmed={onPaymentConfirmed}
        />
      );
    });
    return { root: tree.root, onPaymentConfirmed };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  it('offers Confirm Order, not PayFast, when there is nothing to pay', async () => {
    const { root } = await renderModal(0);
    expect(root.findAllByProps({ testID: 'covered-notice' }).length).toBeGreaterThan(0);
    expect(textOf(root)).toContain('Confirm Order');
    expect(textOf(root)).not.toContain('with PayFast');
  });

  it('still offers PayFast for an amount to pay', async () => {
    const { root } = await renderModal(56.5);
    expect(root.findAllByProps({ testID: 'covered-notice' })).toHaveLength(0);
    expect(textOf(root)).toContain('Pay R 56.50 with PayFast');
  });

  it('confirms once the server says the intent is covered, and never opens PayFast', async () => {
    (createPayFastCheckout as jest.Mock).mockResolvedValue({ intentId: 'i1', amount: 0, orderNumbers: ['A'], covered: true });
    (fetchPaymentIntentStatus as jest.Mock).mockResolvedValue('covered');
    const { root, onPaymentConfirmed } = await renderModal(0);
    await act(async () => root.findByProps({ testID: 'checkout-submit' }).props.onPress());
    expect(fetchPaymentIntentStatus).toHaveBeenCalledWith('i1');
    expect(onPaymentConfirmed).toHaveBeenCalledTimes(1);
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  });

  it('does not claim success when the server copy is not covered', async () => {
    (createPayFastCheckout as jest.Mock).mockResolvedValue({ intentId: 'i1', amount: 0, orderNumbers: ['A'], covered: true });
    (fetchPaymentIntentStatus as jest.Mock).mockResolvedValue('pending');
    const { root, onPaymentConfirmed } = await renderModal(0);
    await act(async () => root.findByProps({ testID: 'checkout-submit' }).props.onPress());
    expect(onPaymentConfirmed).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Checkout Error', expect.stringContaining('could not be confirmed'));
  });

  it('refuses a "covered" answer that still carries an amount', async () => {
    (createPayFastCheckout as jest.Mock).mockResolvedValue({ intentId: 'i1', amount: 10, orderNumbers: ['A'], covered: true });
    const { root, onPaymentConfirmed } = await renderModal(0);
    await act(async () => root.findByProps({ testID: 'checkout-submit' }).props.onPress());
    expect(onPaymentConfirmed).not.toHaveBeenCalled();
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith('Checkout Error', expect.stringContaining('could not be verified'));
  });
});

describe('Admin > Orders > Log (v28)', () => {
  const entries = [
    {
      id: 2, orderId: 'o1', orderNumber: 'ORD-1', deliveryDate: '2026-11-26', companyName: 'TestCo',
      fromStatus: 'paid_scheduled', toStatus: 'out_for_delivery', actor: 'admin', changedBy: 'a1',
      changedByName: 'Jane Admin', changedAt: '2026-11-26T08:00:00Z',
    },
    {
      id: 1, orderId: 'o2', orderNumber: 'ORD-2', deliveryDate: '2026-11-27', companyName: 'OtherCo',
      fromStatus: 'pending_payment', toStatus: 'paid_scheduled', actor: 'system', changedBy: null,
      changedByName: '', changedAt: '2026-11-25T07:00:00Z',
    },
  ];

  const renderLog = async () => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<AdminStatusLogTab />);
    });
    return tree.root;
  };

  beforeEach(() => jest.clearAllMocks());

  it('lists each change with who made it', async () => {
    (fetchOrderStatusLogFromDb as jest.Mock).mockResolvedValue(entries);
    const root = await renderLog();
    const text = textOf(root);
    expect(text).toContain('2 changes');
    expect(text).toContain('Paid, scheduled → Out for delivery');
    expect(text).toContain('Admin: Jane Admin');
    expect(text).toContain('PayFast');
    expect(textOf(root.findAllByProps({ testID: 'status-log-2' })[0])).toContain('26 Nov, 10:00');
  });

  it('search narrows the list', async () => {
    (fetchOrderStatusLogFromDb as jest.Mock).mockResolvedValue(entries);
    const root = await renderLog();
    const input = root.findAll((n) => typeof n.props.onChangeText === 'function')[0];
    await act(async () => input.props.onChangeText('otherco'));
    expect(root.findAllByProps({ testID: 'status-log-2' })).toHaveLength(0);
    expect(root.findAllByProps({ testID: 'status-log-1' }).length).toBeGreaterThan(0);
  });

  it('a longer period asks for older changes', async () => {
    (fetchOrderStatusLogFromDb as jest.Mock).mockResolvedValue([]);
    const root = await renderLog();
    const today = (fetchOrderStatusLogFromDb as jest.Mock).mock.calls[0][0];
    await act(async () => root.findAllByProps({ testID: 'status-log-period-month' })[0].props.onPress());
    const month = (fetchOrderStatusLogFromDb as jest.Mock).mock.calls[1][0];
    expect(Date.parse(today) - Date.parse(month)).toBe(30 * 86400000);
    expect(textOf(root)).toContain('No order changed status in this period.');
  });

  it('says so when the log cannot be loaded', async () => {
    (fetchOrderStatusLogFromDb as jest.Mock).mockResolvedValue(null);
    const root = await renderLog();
    expect(textOf(root)).toContain('could not be loaded');
  });

  it('Today starts at midnight SAST', () => {
    expect(periodStartIso(0, new Date('2026-11-26T08:00:00Z'))).toBe('2026-11-25T22:00:00.000Z');
    expect(periodStartIso(0, new Date('2026-11-25T23:30:00Z'))).toBe('2026-11-25T22:00:00.000Z');
    expect(periodStartIso(7, new Date('2026-11-26T08:00:00Z'))).toBe('2026-11-18T22:00:00.000Z');
  });
});
