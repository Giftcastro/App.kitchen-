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

interface PayFastModalProps {
  visible: boolean;
  onClose: () => void;
  totalZar?: number;
  totalZarAmount?: number;
  totalZarFormatted: string;
  itemCount: number;
  selectedDateOption?: DeliveryDateOption;
  userLocation?: string;
  userEmail?: string;
  onPaymentSuccess: (paymentMethod: 'Instant EFT' | 'Credit/Debit Card' | 'Masterpass' | 'PayFast Sandbox', paymentRef: string) => void | Promise<void>;
}

type PaymentMethodKey = 'eft' | 'card' | 'masterpass';

export const PayFastModal: React.FC<PayFastModalProps> = ({
  visible,
  onClose,
  totalZar,
  totalZarAmount,
  totalZarFormatted,
  itemCount,
  selectedDateOption,
  userLocation: customUserLocation,
  userEmail,
  onPaymentSuccess,
}) => {
  const { theme, isDark } = useTheme();
  const { currentUser } = useAuth();

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodKey>('eft');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const userLocation = customUserLocation || (currentUser
    ? `${currentUser.companyName} • ${currentUser.deliveryFloor}`
    : 'Intellect Design • Floor 3 (Reception Pantry)');

  const handlePayFastLaunch = async () => {
    setIsProcessing(true);

    try {
      // In sandbox/production, build PayFast payment URL
      const paymentRef = `PF-${Date.now().toString().slice(-7)}`;
      const amount = (totalZar !== undefined ? totalZar : totalZarAmount !== undefined ? totalZarAmount : 0).toFixed(2);
      const sandboxUrl = `https://sandbox.payfast.co.za/eng/process?cmd=_paynow&receiver=10000100&amount=${amount}&item_name=KitchenCo+Lunch+Schedule&custom_str1=${encodeURIComponent(userLocation)}`;

      // Open secure PayFast Gateway via in-app browser
      const result = await WebBrowser.openAuthSessionAsync(
        sandboxUrl,
        'kitchenco://payment-success'
      );

      setIsProcessing(false);

      if (result.type === 'success' || result.type === 'dismiss') {
        const methodMap: Record<PaymentMethodKey, 'Instant EFT' | 'Credit/Debit Card' | 'Masterpass'> = {
          eft: 'Instant EFT',
          card: 'Credit/Debit Card',
          masterpass: 'Masterpass',
        };

        onPaymentSuccess(methodMap[selectedMethod], paymentRef);
      }
    } catch (err: any) {
      setIsProcessing(false);
      Alert.alert(
        'PayFast Gateway Error',
        err.message || 'Unable to initialize secure PayFast gateway redirect. Please try again.'
      );
    }
  };

  const handleSimulateInstantSuccess = () => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      const paymentRef = `PF-SIM-${Math.floor(1000000 + Math.random() * 9000000)}`;
      onPaymentSuccess('PayFast Sandbox', paymentRef);
    }, 600);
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
                <Ionicons name="card" size={16} color={theme.textPrimary} />
                <Text style={[styles.payfastBadgeText, { color: theme.textPrimary }]}>PayFast Secure Checkout</Text>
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
              <Text style={[styles.destSubtitle, { color: theme.textSecondary }]}>
                Scheduled Delivery: {selectedDateOption ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}` : '12:00 PM'} • 12:00 PM Drop
              </Text>
            </View>

            {/* Payment Methods */}
            <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
              SELECT PAYMENT METHOD
            </Text>

            {/* 1. Instant EFT */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSelectedMethod('eft')}
              style={[
                styles.methodCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                selectedMethod === 'eft' && { borderColor: theme.textPrimary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <View style={styles.methodLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                  <Ionicons name="flash" size={18} color={theme.textPrimary} />
                </View>
                <View>
                  <Text style={[styles.methodTitle, { color: theme.textPrimary }]}>Instant EFT (Capitec Pay / Ozow)</Text>
                  <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>
                    Capitec, FNB, Standard Bank, Nedbank, Absa, Investec
                  </Text>
                </View>
              </View>
              <Ionicons
                name={selectedMethod === 'eft' ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={selectedMethod === 'eft' ? theme.textPrimary : theme.textMuted}
              />
            </TouchableOpacity>

            {/* 2. Credit / Debit Card */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSelectedMethod('card')}
              style={[
                styles.methodCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                selectedMethod === 'card' && { borderColor: theme.textPrimary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <View style={styles.methodLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                  <Ionicons name="card-outline" size={18} color={theme.textPrimary} />
                </View>
                <View>
                  <Text style={[styles.methodTitle, { color: theme.textPrimary }]}>Debit / Credit Card</Text>
                  <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>
                    Visa, Mastercard (3D Secure Protected)
                  </Text>
                </View>
              </View>
              <Ionicons
                name={selectedMethod === 'card' ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={selectedMethod === 'card' ? theme.textPrimary : theme.textMuted}
              />
            </TouchableOpacity>

            {/* 3. Masterpass QR */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSelectedMethod('masterpass')}
              style={[
                styles.methodCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                selectedMethod === 'masterpass' && { borderColor: theme.textPrimary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <View style={styles.methodLeft}>
                <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                  <Ionicons name="qr-code-outline" size={18} color={theme.textPrimary} />
                </View>
                <View>
                  <Text style={[styles.methodTitle, { color: theme.textPrimary }]}>Masterpass / SnapScan QR</Text>
                  <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>
                    Scan and pay with your banking app
                  </Text>
                </View>
              </View>
              <Ionicons
                name={selectedMethod === 'masterpass' ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={selectedMethod === 'masterpass' ? theme.textPrimary : theme.textMuted}
              />
            </TouchableOpacity>

            {/* Security Guarantee Pill */}
            <View style={[styles.securityBadge, { backgroundColor: theme.surfaceHighlight }]}>
              <Ionicons name="lock-closed" size={14} color={theme.textPrimary} />
              <Text style={[styles.securityText, { color: theme.textSecondary }]}>
                256-Bit SSL Encrypted • PCI DSS Level 1 Certified
              </Text>
            </View>

            {/* Pay Button CTA */}
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isProcessing}
              onPress={handlePayFastLaunch}
              style={[styles.payBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
            >
              {isProcessing ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color={isDark ? '#000000' : '#FFFFFF'} />
                  <Text style={[styles.payBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Redirecting to PayFast...</Text>
                </View>
              ) : (
                <Text style={[styles.payBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                  Pay {totalZarFormatted} with PayFast →
                </Text>
              )}
            </TouchableOpacity>

            {/* Sandbox Simulation Bypass */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleSimulateInstantSuccess}
              style={styles.sandboxLink}
            >
              <Text style={[styles.sandboxLinkText, { color: theme.textSecondary }]}>
                ⚡ Instant Test Simulator (Bypass Webview)
              </Text>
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
