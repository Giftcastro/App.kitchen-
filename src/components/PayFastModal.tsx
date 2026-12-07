import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { DeliveryDateOption } from '../types';
import {
  cancelMyCheckout,
  CheckoutCartPayload,
  createPayFastCheckout,
  fetchPaymentIntentStatus,
  PaymentIntentStatus,
} from '../services/supabaseDataService';
import { reportError } from '../services/errorReporting';
import { checkoutNextStep, isFullyCovered } from '../utils/checkoutOutcome';

interface PayFastModalProps {
  visible: boolean;
  onClose: () => void;
  totalZarFormatted: string;
  /** The amount the screen expects. R 0 means discounts cover everything (v28): no PayFast. */
  amountDue: number;
  itemCount: number;
  selectedDateOption?: DeliveryDateOption;
  deliveryDatesSummary?: string;
  userLocation?: string;
  userEmail?: string;
  checkoutPayload: CheckoutCartPayload;
  onPaymentConfirmed: () => void | Promise<void>;
}

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortIsoDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return `${SHORT_DAYS[dt.getDay()]}, ${dt.getDate()} ${SHORT_MONTHS[dt.getMonth()]}`;
}

const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 15 * 60 * 1000;
const GRACE_AFTER_BROWSER_CLOSE_MS = 20000;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// PayFast sends the browser to payfast-return, which hands over to one of these. The prefix
// is what the auth session waits for, so it must match both (Android compares by prefix).
const RETURN_URL_PREFIX = 'kitchenco://payment';
const CANCEL_RETURN_URL = 'kitchenco://payment-cancel';

interface BrowserState {
  closedAt: number | null;
  /** The customer left PayFast through its Cancel link, e.g. after a declined card. */
  cancelled: boolean;
}

type PaymentOutcome = PaymentIntentStatus | 'customer_cancelled';

// Payment is settled by PayFast's notification to our server. The browser
// closing, however it closes, says nothing about whether money moved. Only a
// return through PayFast's Cancel link tells us the customer gave up.
async function waitForPaymentResult(intentId: string, browser: () => BrowserState): Promise<PaymentOutcome> {
  const started = Date.now();
  while (Date.now() - started < MAX_WAIT_MS) {
    const status = await fetchPaymentIntentStatus(intentId);
    if (status && status !== 'pending') return status;
    const { closedAt, cancelled } = browser();
    if (cancelled) return 'customer_cancelled';
    if (closedAt && Date.now() - closedAt > GRACE_AFTER_BROWSER_CLOSE_MS) return 'pending';
    await delay(POLL_INTERVAL_MS);
  }
  return 'pending';
}

export const PayFastModal: React.FC<PayFastModalProps> = ({
  visible,
  onClose,
  totalZarFormatted,
  amountDue,
  itemCount,
  selectedDateOption,
  deliveryDatesSummary,
  userLocation: customUserLocation,
  userEmail,
  checkoutPayload,
  onPaymentConfirmed,
}) => {
  const { theme } = useTheme();
  const { currentUser } = useAuth();

  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const userLocation = customUserLocation || (currentUser
    ? `${currentUser.companyName}${currentUser.deliveryFloor ? ` • ${currentUser.deliveryFloor}` : ''}`
    : 'Corporate Partner');

  const payloadDates = checkoutPayload?.dates || [];
  const scheduledDeliveryText =
    deliveryDatesSummary ||
    (payloadDates.length > 1
      ? `${payloadDates.length} delivery days`
      : payloadDates.length === 1
      ? formatShortIsoDate(payloadDates[0].date)
      : selectedDateOption
      ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}`
      : 'Next available day');

  const covered = isFullyCovered(amountDue, itemCount);

  const handlePayFastLaunch = async () => {
    setIsProcessing(true);

    try {
      const checkout = await createPayFastCheckout(checkoutPayload);
      const next = checkoutNextStep(checkout);
      if (next === 'confirmed') {
        // The server confirmed the orders itself. Read it back before telling the customer.
        const status = await fetchPaymentIntentStatus(checkout.intentId);
        if (status !== 'covered') {
          throw new Error('Your order could not be confirmed. Please check Orders before trying again.');
        }
        await onPaymentConfirmed();
        return;
      }
      // Refuse to open anything except PayFast, whatever the response says.
      if (next !== 'payfast' || !checkout.redirectUrl) {
        throw new Error('Secure checkout could not be verified. Please try again.');
      }
      const redirectUrl = checkout.redirectUrl;

      const browser: BrowserState = { closedAt: null, cancelled: false };
      WebBrowser.openAuthSessionAsync(redirectUrl, RETURN_URL_PREFIX)
        .then((result) => {
          if (result.type === 'success' && result.url.startsWith(CANCEL_RETURN_URL)) browser.cancelled = true;
        })
        .catch((err) => reportError('payfast_browser', err))
        .finally(() => {
          browser.closedAt = Date.now();
        });

      let outcome = await waitForPaymentResult(checkout.intentId, () => browser);
      try {
        WebBrowser.dismissAuthSession();
      } catch {
        // Already closed.
      }

      if (outcome === 'customer_cancelled') {
        // Close the checkout now so a retry is not held back by the attempt limit. If that
        // fails, it expires by itself; the server's answer wins if PayFast confirmed meanwhile.
        outcome = (await cancelMyCheckout(checkout.intentId)) ?? 'cancelled';
      }

      if (outcome === 'paid') {
        await onPaymentConfirmed();
      } else if (outcome === 'pending') {
        Alert.alert(
          'Payment Not Confirmed Yet',
          'We have not heard back from PayFast. If your payment went through, your order will appear in Orders shortly. If your card was declined, no order was placed. Your cart has been kept.'
        );
      } else if (outcome === 'amount_mismatch') {
        Alert.alert(
          'Payment Needs Checking',
          'PayFast reported a payment that does not match your order total, so the order was not placed. Please contact support before paying again.'
        );
      } else {
        Alert.alert(
          "Payment Didn't Go Through",
          'Your card may have been declined, or the payment was cancelled. No order was placed and your cart is saved.',
          [
            { text: 'Not now', style: 'cancel' },
            // Deferred so this attempt finishes before the next one starts.
            { text: 'Try again', onPress: () => setTimeout(() => void handlePayFastLaunch(), 0) },
          ]
        );
      }
    } catch (err: any) {
      reportError('payfast_checkout', err);
      Alert.alert('Checkout Error', err.message || 'Unable to start PayFast checkout. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
          {/* Handle */}
          <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleContainer}>
              <View style={styles.payfastBadge}>
                <Ionicons name={covered ? 'gift' : 'card'} size={16} color={theme.textPrimary} />
                <Text style={[styles.payfastBadgeText, { color: theme.textPrimary }]}>
                  {covered ? 'Covered by your company' : 'PayFast Secure Checkout'}
                </Text>
              </View>
              <Text style={[styles.amountDueText, { color: theme.textPrimary }]}>
                {totalZarFormatted}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.surface }]}
              disabled={isProcessing}
            >
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* Delivery Destination Verification */}
            <View style={[styles.destCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.destRow}>
                <Ionicons name="location" size={16} color={theme.textPrimary} />
                <Text style={[styles.destTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                  {userLocation}
                </Text>
              </View>
              <Text testID="payfast-delivery-summary" style={[styles.destSubtitle, { color: theme.textSecondary }]}>
                Scheduled Delivery: {scheduledDeliveryText} • Lunchtime delivery
              </Text>
            </View>

            {covered ? (
              <View
                testID="covered-notice"
                style={[styles.methodCard, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}
              >
                <View style={styles.methodLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                    <Ionicons name="checkmark-done" size={18} color={theme.textPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.methodTitle, { color: theme.textPrimary }]}>Nothing to pay</Text>
                    <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>
                      Your company's discounts cover these meals in full. Confirm and your order is placed; no payment page opens.
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.methodCard,
                  { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                ]}
              >
                <View style={styles.methodLeft}>
                  <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                    <Ionicons name="shield-checkmark" size={18} color={theme.textPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.methodTitle, { color: theme.textPrimary }]}>PayFast Secure Gateway</Text>
                    <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>
                      Instant EFT (Capitec Pay / Ozow), Card &amp; Masterpass
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Pay Button CTA */}
            <TouchableOpacity
              testID="checkout-submit"
              activeOpacity={0.85}
              disabled={isProcessing}
              onPress={handlePayFastLaunch}
              style={[styles.payBtn, { backgroundColor:theme.primary}]}
            >
              {isProcessing ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={theme.onPrimary} />
                  <Text style={[styles.payBtnText, { color:theme.onPrimary}]}>
                    {covered ? 'Confirming your order...' : 'Redirecting to PayFast...'}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.payBtnText, { color:theme.onPrimary}]}>
                  {covered ? 'Confirm Order →' : `Pay ${totalZarFormatted} with PayFast →`}
                </Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '90%',
    borderTopWidth: 1,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTitleContainer: {
    gap: 4,
  },
  payfastBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  payfastBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  amountDueText: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 10,
  },
  destCard: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 4,
  },
  destRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  destTitle: {
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  destSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 24,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  methodLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 8,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  methodDesc: {
    fontSize: 11,
    fontWeight: '500',
  },
  securityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    marginVertical: 12,
  },
  securityText: {
    fontSize: 11,
    fontWeight: '600',
  },
  payBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  payBtnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sandboxLink: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  sandboxLinkText: {
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
