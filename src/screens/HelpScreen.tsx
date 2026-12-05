import React, { useMemo, useState } from 'react';
import { COMPANY } from '../config/business';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { SubPageHeader } from '../components/SubPageHeader';
import { CancellationPolicyModal } from '../components/CancellationPolicyModal';
import { submitComplaintToDb } from '../services/supabaseDataService';
import { useContactEmails } from '../services/contactEmails';
import { COMPLAINT_CATEGORIES, ComplaintCategory, complaintEligibleOrders } from '../utils/complaints';

interface HelpScreenProps {
  onBack: () => void;
}


/** Help & Support, opened from Profile › Help: report a problem, the cutoff policy, contact the desk. */
export const HelpScreen: React.FC<HelpScreenProps> = ({ onBack }) => {
  const { theme } = useTheme();
  const { currentUser } = useAuth();
  const { orderHistory } = useCart();
  const contact = useContactEmails();

  const [isComplaintModalOpen, setIsComplaintModalOpen] = useState<boolean>(false);
  const [isPolicyOpen, setIsPolicyOpen] = useState<boolean>(false);

  const [complaintType, setComplaintType] = useState<ComplaintCategory | 'cancellation'>('order_not_arrived');
  const complaintOrders = useMemo(() => complaintEligibleOrders(orderHistory), [orderHistory]);
  // '' means the complaint is not about one order.
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [complaintBody, setComplaintBody] = useState<string>('');
  const [isSubmittingComplaint, setIsSubmittingComplaint] = useState<boolean>(false);

  const openComplaintForm = () => {
    setComplaintType('order_not_arrived');
    setSelectedOrderId(complaintOrders[0]?.id || '');
    setComplaintBody('');
    setIsComplaintModalOpen(true);
  };

  const handleSupportContact = () => {
    Alert.alert(
      'Kitchen Co. Support Desk',
      `Email: ${contact.helpSupport}\nWeb: ${COMPANY.website}`,
      [
        {
          text: 'Send Email',
          onPress: () => Linking.openURL(`mailto:${contact.helpSupport}?subject=Kitchen%20Co%20Inquiry`),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSubmitComplaint = async () => {
    if (complaintType === 'cancellation') {
      setIsComplaintModalOpen(false);
      setIsPolicyOpen(true);
      return;
    }
    if (!complaintBody.trim()) {
      Alert.alert('Details Required', 'Please describe what happened so the kitchen team can look into it.');
      return;
    }
    if (!currentUser?.id || isSubmittingComplaint) return;
    setIsSubmittingComplaint(true);
    const ticketRef = await submitComplaintToDb(currentUser.id, complaintType, complaintBody, selectedOrderId || undefined);
    setIsSubmittingComplaint(false);
    if (!ticketRef) {
      Alert.alert('Not Sent', 'Your complaint could not be saved. Please try again.');
      return;
    }
    setIsComplaintModalOpen(false);
    setComplaintBody('');
    Alert.alert(
      'Complaint Received',
      `Your reference is ${ticketRef}.\nThe kitchen team will contact you at ${currentUser?.email}. You can also email ${contact.helpSupport} and quote this reference.`,
      [{ text: 'OK' }]
    );
  };

  const Row: React.FC<{
    icon: keyof typeof Ionicons.glyphMap;
    iconColor?: string;
    title: string;
    subtitle: string;
    onPress: () => void;
  }> = ({ icon, iconColor, title, subtitle, onPress }) => (
    <TouchableOpacity onPress={onPress} style={styles.navRow} activeOpacity={0.7} accessibilityRole="button">
      <View style={styles.navLeft}>
        <Ionicons name={icon} size={18} color={iconColor || theme.textPrimary} />
        <View style={styles.navText}>
          <Text style={[styles.navTitle, { color: theme.textPrimary }]}>{title}</Text>
          <Text style={[styles.navSubtitle, { color: theme.textSecondary }]}>{subtitle}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <SubPageHeader title="Help & Support" subtitle="Problems, policies and the kitchen desk" onBack={onBack} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>SUPPORT &amp; COMPLAINTS</Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Row
              icon="document-text-outline"
              iconColor={theme.error}
              title="Report a Problem"
              subtitle="Order not arrived, missing or wrong meal, food quality, anything else"
              onPress={openComplaintForm}
            />
            <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />
            <Row
              icon="shield-checkmark-outline"
              title="Cancellation & Cutoff Policy"
              subtitle="9:00 AM SAST, two business days before delivery"
              onPress={() => setIsPolicyOpen(true)}
            />
            <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />
            <Row
              icon="help-buoy-outline"
              title="Contact Kitchen Desk"
              subtitle={contact.helpSupport}
              onPress={handleSupportContact}
            />
          </View>
        </View>
      </ScrollView>

      {/* Report a Problem */}
      <Modal visible={isComplaintModalOpen} transparent animationType="slide" onRequestClose={() => setIsComplaintModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlayBottom}
        >
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.sheetGrabber, { backgroundColor: theme.surfaceBorderLight }]} />
            <View style={styles.sheetHeaderRow}>
              <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>Report a Problem</Text>
              <TouchableOpacity
                onPress={() => setIsComplaintModalOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={[styles.sheetCloseBtn, { backgroundColor: theme.chipBg }]}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>1. What went wrong?</Text>
              <View style={styles.complaintOptionsRow}>
                {COMPLAINT_CATEGORIES.map((c) => (
                  <TouchableOpacity
                    key={c.key}
                    onPress={() => {
                      setComplaintType(c.key);
                      if (!c.needsOrder) setSelectedOrderId('');
                      else if (!selectedOrderId) setSelectedOrderId(complaintOrders[0]?.id || '');
                    }}
                    style={[
                      styles.complaintTypeBtn,
                      {
                        backgroundColor: complaintType === c.key ? theme.primaryMuted : theme.chipBg,
                        borderColor: complaintType === c.key ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.complaintTypeBtnText, { color: theme.textPrimary }]}>{c.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  onPress={() => setComplaintType('cancellation')}
                  style={[
                    styles.complaintTypeBtn,
                    {
                      backgroundColor: complaintType === 'cancellation' ? theme.primaryMuted : theme.chipBg,
                      borderColor: complaintType === 'cancellation' ? theme.primary : theme.surfaceBorder,
                    },
                  ]}
                >
                  <Text style={[styles.complaintTypeBtnText, { color: theme.textPrimary }]}>Cancel an order</Text>
                </TouchableOpacity>
              </View>

              {complaintType === 'cancellation' ? (
                <View style={[styles.cancellationWarningBox, { backgroundColor: theme.goldWarningSurface, borderColor: theme.goldWarningBorder }]}>
                  <Text style={[styles.cancellationWarningTitle, { color: theme.textPrimary }]}>⚠️ Orders Cannot Be Cancelled</Text>
                  <Text style={[styles.cancellationWarningText, { color: theme.textSecondary }]}>
                    Kitchen Co. prepares meals on an exact corporate zero-waste schedule. Tap below to review the full policy.
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setIsComplaintModalOpen(false);
                      setIsPolicyOpen(true);
                    }}
                    style={[styles.viewPolicyBtn, { backgroundColor: theme.primary }]}
                  >
                    <Text style={[styles.viewPolicyBtnText, { color: theme.textInverse }]}>View Cancellation Policy</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Text style={[styles.formLabel, { color: theme.textSecondary, marginTop: 14 }]}>2. Which order is it about?</Text>
                  {[...complaintOrders, null].map((o) => {
                    const id = o?.id || '';
                    const isSelected = selectedOrderId === id;
                    return (
                      <TouchableOpacity
                        key={id || 'none'}
                        onPress={() => setSelectedOrderId(id)}
                        style={[
                          styles.orderPickerContainer,
                          {
                            backgroundColor: isSelected ? theme.primaryMuted : theme.chipBg,
                            borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                          },
                        ]}
                      >
                        <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                          {o ? `${o.deliveryDateFormatted || o.targetDeliveryDate}` : 'Not about one order'}
                        </Text>
                        <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                          {o
                            ? `${o.orderNumber} · ${o.items.reduce((s, i) => s + i.quantity, 0)} meal(s)`
                            : 'A general question or problem'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  <Text style={[styles.formLabel, { color: theme.textSecondary, marginTop: 14 }]}>3. Tell us what happened</Text>
                  <TextInput
                    value={complaintBody}
                    onChangeText={setComplaintBody}
                    placeholder="For example: one of the two meals was missing at reception."
                    placeholderTextColor={theme.textMuted}
                    multiline
                    numberOfLines={4}
                    maxLength={2000}
                    style={[styles.complaintInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                  />

                  <TouchableOpacity
                    onPress={handleSubmitComplaint}
                    disabled={isSubmittingComplaint}
                    style={[styles.submitComplaintBtn, { backgroundColor: theme.primary, opacity: isSubmittingComplaint ? 0.6 : 1 }]}
                  >
                    <Text style={[styles.submitComplaintBtnText, { color: theme.textInverse }]}>
                      {isSubmittingComplaint ? 'SENDING…' : 'SEND TO THE KITCHEN TEAM'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CancellationPolicyModal visible={isPolicyOpen} onClose={() => setIsPolicyOpen(false)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 112, gap: 20 },
  sectionBlock: { gap: 8 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginLeft: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14 },
  divider: { height: 1, marginVertical: 10 },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingVertical: 6, gap: 8 },
  navLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 },
  navText: { marginLeft: 10, flex: 1, minWidth: 0 },
  navTitle: { fontSize: 14, fontWeight: '600' },
  navSubtitle: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  modalOverlayBottom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '85%',
  },
  sheetGrabber: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 18, fontWeight: '700', fontFamily: typography.heading },
  sheetCloseBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  formLabel: { fontSize: 11, fontWeight: '700', marginBottom: 6 },
  complaintOptionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  complaintTypeBtn: {
    flexGrow: 1,
    flexBasis: '45%',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  complaintTypeBtnText: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  cancellationWarningBox: { padding: 14, borderRadius: 12, borderWidth: 1, marginTop: 10, alignItems: 'center' },
  cancellationWarningTitle: { fontSize: 13, fontWeight: '700' },
  cancellationWarningText: { fontSize: 11, textAlign: 'center', marginVertical: 8, lineHeight: 15 },
  viewPolicyBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16 },
  viewPolicyBtnText: { fontSize: 11, fontWeight: '700' },
  orderPickerContainer: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 6, gap: 2 },
  complaintInput: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    height: 80,
    textAlignVertical: 'top',
    fontSize: 12,
  },
  submitComplaintBtn: { height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  submitComplaintBtnText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
});
