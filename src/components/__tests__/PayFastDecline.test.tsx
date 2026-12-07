import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AlertButton } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { PayFastModal } from '../PayFastModal';
import {
  cancelMyCheckout,
  createPayFastCheckout,
  fetchPaymentIntentStatus,
} from '../../services/supabaseDataService';

jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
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
  cancelMyCheckout: jest.fn(),
  createPayFastCheckout: jest.fn(),
  fetchPaymentIntentStatus: jest.fn(),
}));

const CHECKOUT = {
  intentId: 'i1',
  amount: 56.5,
  orderNumbers: ['A'],
  redirectUrl: 'https://sandbox.payfast.co.za/eng/process?m_payment_id=i1',
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('declined or cancelled PayFast payment', () => {
  const pay = async () => {
    const onPaymentConfirmed = jest.fn();
    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <PayFastModal
          visible
          onClose={jest.fn()}
          totalZarFormatted="R 56.50"
          amountDue={56.5}
          itemCount={1}
          checkoutPayload={{ dates: [] }}
          onPaymentConfirmed={onPaymentConfirmed}
        />
      );
    });
    await act(async () => tree.root.findByProps({ testID: 'checkout-submit' }).props.onPress());
    return { onPaymentConfirmed };
  };

  const returnThroughCancel = () =>
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'success', url: 'kitchenco://payment-cancel' });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    (createPayFastCheckout as jest.Mock).mockResolvedValue(CHECKOUT);
    (fetchPaymentIntentStatus as jest.Mock).mockResolvedValue('pending');
  });

  it('waits for both PayFast returns, success and cancel', async () => {
    returnThroughCancel();
    (cancelMyCheckout as jest.Mock).mockResolvedValue('cancelled');
    await pay();
    const prefix = (WebBrowser.openAuthSessionAsync as jest.Mock).mock.calls[0][1];
    expect('kitchenco://payment-success'.startsWith(prefix)).toBe(true);
    expect('kitchenco://payment-cancel'.startsWith(prefix)).toBe(true);
  });

  it('closes the checkout at once and offers Try again after Cancel on PayFast', async () => {
    returnThroughCancel();
    (cancelMyCheckout as jest.Mock).mockResolvedValue('cancelled');
    const { onPaymentConfirmed } = await pay();

    expect(cancelMyCheckout).toHaveBeenCalledWith('i1');
    expect(onPaymentConfirmed).not.toHaveBeenCalled();
    const [title, message, buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe("Payment Didn't Go Through");
    expect(message).toContain('declined');
    expect(message).toContain('cart is saved');
    expect((buttons as AlertButton[]).map((b) => b.text)).toEqual(['Not now', 'Try again']);

    await act(async () => {
      (buttons as AlertButton[])[1].onPress?.();
      await tick();
    });
    expect(createPayFastCheckout).toHaveBeenCalledTimes(2);
  });

  it('still confirms the order if PayFast confirmed payment before the cancel landed', async () => {
    returnThroughCancel();
    (cancelMyCheckout as jest.Mock).mockResolvedValue('paid');
    const { onPaymentConfirmed } = await pay();
    expect(onPaymentConfirmed).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('shows the decline message when the cancel call cannot reach the server', async () => {
    returnThroughCancel();
    (cancelMyCheckout as jest.Mock).mockResolvedValue(null);
    await pay();
    expect(Alert.alert).toHaveBeenCalledWith("Payment Didn't Go Through", expect.any(String), expect.any(Array));
  });

  it('shows the decline message when PayFast reports the payment failed', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockReturnValue(new Promise(() => {}));
    (fetchPaymentIntentStatus as jest.Mock).mockResolvedValue('failed');
    const { onPaymentConfirmed } = await pay();
    expect(cancelMyCheckout).not.toHaveBeenCalled();
    expect(onPaymentConfirmed).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith("Payment Didn't Go Through", expect.any(String), expect.any(Array));
  });

  it('does not invite a second payment when the amount did not match', async () => {
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockReturnValue(new Promise(() => {}));
    (fetchPaymentIntentStatus as jest.Mock).mockResolvedValue('amount_mismatch');
    await pay();
    const [title, message, buttons] = (Alert.alert as jest.Mock).mock.calls[0];
    expect(title).toBe('Payment Needs Checking');
    expect(message).toContain('contact support');
    expect(buttons).toBeUndefined();
  });
});
