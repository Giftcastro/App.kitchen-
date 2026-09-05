import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  Platform,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { ThemeMode, OrderHistoryItem } from '../types';
import { FloorPickerModal } from '../components/FloorPickerModal';
import { TaxInvoiceModal } from '../components/TaxInvoiceModal';
import { CancellationPolicyModal } from '../components/CancellationPolicyModal';

interface ProfileScreenProps {
  onNavigateToHistory?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ onNavigateToHistory }) => {
  const { theme, isDark, themeMode, setThemeMode } = useTheme();
  const { currentUser, updateDropoffFloor, updateUserProfile, signOut } = useAuth();
  const { orderHistory, corporateAccounts } = useCart();

  const [isFloorPickerOpen, setIsFloorPickerOpen] = useState<boolean>(false);
  const [selectedInvoice, setSelectedInvoice] = useState<OrderHistoryItem | null>(null);
  const [isPolicyOpen, setIsPolicyOpen] = useState<boolean>(false);

  // Phone editing state
  const [isEditPhoneOpen, setIsEditPhoneOpen] = useState<boolean>(false);
  const [phoneInput, setPhoneInput] = useState<string>(currentUser?.phoneNumber || '');

  // Dynamic corporate floor configuration
  const userCompany = corporateAccounts.find(
    (c) => c.id === currentUser?.companyId || c.domains.includes(currentUser?.email?.split('@')[1] || '')
  ) || corporateAccounts[0];
  const availableFloors = userCompany?.locations || [];
  const canChangeFloor = availableFloors.length > 1;

  const getInitials = (name?: string) => {
    if (!name) return 'AV';
    const parts = name.split(' ');
    return parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : name.substring(0, 2).toUpperCase();
  };

  const handleSupportContact = () => {
    Alert.alert(
      'Contact Kitchen Support',
      'Choose your preferred contact channel for the Sandton Culinary Desk:',
      [
        {
          text: 'Email Support Desk',
          onPress: () => Linking.openURL('mailto:support@yourkitchenco.co.za?subject=Corporate%20Meal%20Inquiry%20-%20Intellect%20Design'),
        },
        {
          text: 'Call Kitchen Line',
          onPress: () => Linking.openURL('tel:+27115550199'),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSignOutPress = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out of Kitchen Co.? You will need to verify your corporate email to log back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => signOut(),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={[styles.headerBar, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Account & Workplace</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* 1. Header & Profile Summary Card */}
        <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.profileHeaderRow}>
            <View style={[styles.avatarCircle, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}>
              <Text style={[styles.avatarText, { color: theme.primary }]}>
                {getInitials(currentUser?.fullName)}
              </Text>
            </View>

            <View style={styles.profileInfo}>
              <Text style={[styles.fullName, { color: theme.textPrimary }]}>
                {currentUser?.fullName || 'Alex Van Der Berg'}
              </Text>
              <Text style={[styles.emailText, { color: theme.textSecondary }]}>
                {currentUser?.email || 'alex.vanderberg@intellectdesign.com'}
              </Text>

              {/* Verified Partner Badge */}
              <View style={[styles.verifiedBadge, { backgroundColor: theme.successSurface, borderColor: theme.successBorder }]}>
                <Ionicons name="checkmark-circle" size={13} color={theme.success} />
                <Text style={[styles.verifiedText, { color: theme.success }]}>
                  ✔ Verified Intellect Partner
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          <View style={styles.phoneRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="call-outline" size={16} color={theme.textSecondary} />
              <Text style={[styles.phoneLabel, { color: theme.textSecondary }]}>Corporate Phone:</Text>
              <Text style={[styles.phoneValue, { color: theme.textPrimary }]}>
                {currentUser?.phoneNumber || 'Not provided'}
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => {
                setPhoneInput(currentUser?.phoneNumber || '');
                setIsEditPhoneOpen(true);
              }}
              style={[styles.editPhoneBtn, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}
            >
              <Ionicons name="create-outline" size={13} color={theme.textPrimary} />
              <Text style={[styles.editPhoneText, { color: theme.textPrimary }]}>Edit</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Workplace Logistics & Designated Drop-Off Point */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>DESIGNATED DROP-OFF POINT & WORKPLACE</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          {/* Assigned Company */}
          <View style={styles.fieldRow}>
            <View style={styles.fieldLeft}>
              <Ionicons name="business-outline" size={18} color={theme.textPrimary} />
              <View>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Assigned Company</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary }]}>
                  {userCompany?.companyName || currentUser?.companyName || 'Intellect Design Arena'}
                </Text>
              </View>
            </View>
            <View style={[styles.lockedTag, { backgroundColor: theme.surfaceHighlight }]}>
              <Ionicons name="lock-closed" size={11} color={theme.textMuted} />
              <Text style={[styles.lockedTagText, { color: theme.textMuted }]}>Domain Locked</Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          {/* Building Address */}
          <View style={styles.fieldRow}>
            <View style={styles.fieldLeft}>
              <Ionicons name="navigate-outline" size={18} color={theme.textPrimary} />
              <View>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Corporate Building Location</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary }]}>
                  {currentUser?.buildingName || '11 Alice Lane, Sandhurst, Building 1'} (Static)
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          {/* Building Drop-off Floor Picker */}
          <TouchableOpacity
            activeOpacity={canChangeFloor ? 0.7 : 1}
            onPress={() => {
              if (canChangeFloor) {
                setIsFloorPickerOpen(true);
              } else {
                Alert.alert(
                  'Floor Fixed',
                  'Your company profile currently has a single static delivery drop-off location.'
                );
              }
            }}
            style={styles.fieldRowClickable}
          >
            <View style={styles.fieldLeft}>
              <Ionicons name="location-outline" size={18} color={theme.textPrimary} />
              <View>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Drop-off Floor & Pantry</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary, fontWeight: '700' }]}>
                  {currentUser?.deliveryFloor || 'Floor 3 (Reception Pantry)'}
                </Text>
              </View>
            </View>
            {canChangeFloor ? (
              <View style={styles.changeAction}>
                <Text style={[styles.changeActionText, { color: theme.textPrimary }]}>Change</Text>
                <Ionicons name="chevron-forward" size={16} color={theme.textPrimary} />
              </View>
            ) : (
              <View style={[styles.lockedTag, { backgroundColor: theme.surfaceHighlight }]}>
                <Ionicons name="lock-closed" size={11} color={theme.textMuted} />
                <Text style={[styles.lockedTagText, { color: theme.textMuted }]}>Floor Fixed</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          <View style={[styles.pantryNotice, { backgroundColor: theme.surfaceHighlight }]}>
            <Ionicons name="information-circle-outline" size={16} color={theme.textPrimary} />
            <Text style={[styles.pantryNoticeText, { color: theme.textSecondary }]}>
              All corporate lunches are delivered at 12:00 PM SAST into your selected floor pantry cooler.
            </Text>
          </View>
        </View>

        {/* 3. App Appearance & Theme Setting */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>APPEARANCE</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.themeOptionsRow}>
            {/* System Default */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setThemeMode('system')}
              style={[
                styles.themeBtn,
                { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder },
                themeMode === 'system' && { borderColor: theme.primary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <Ionicons
                name="contrast"
                size={20}
                color={themeMode === 'system' ? theme.primary : theme.textSecondary}
              />
              <Text
                style={[
                  styles.themeBtnText,
                  { color: themeMode === 'system' ? theme.primary : theme.textSecondary },
                  themeMode === 'system' && styles.themeBtnTextActive,
                ]}
              >
                System
              </Text>
            </TouchableOpacity>

            {/* Dark Mode */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setThemeMode('dark')}
              style={[
                styles.themeBtn,
                { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder },
                themeMode === 'dark' && { borderColor: theme.primary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <Ionicons
                name="moon"
                size={20}
                color={themeMode === 'dark' ? theme.primary : theme.textSecondary}
              />
              <Text
                style={[
                  styles.themeBtnText,
                  { color: themeMode === 'dark' ? theme.primary : theme.textSecondary },
                  themeMode === 'dark' && styles.themeBtnTextActive,
                ]}
              >
                Dark
              </Text>
            </TouchableOpacity>

            {/* Light Mode */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setThemeMode('light')}
              style={[
                styles.themeBtn,
                { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder },
                themeMode === 'light' && { borderColor: theme.primary, backgroundColor: theme.primaryMuted },
              ]}
            >
              <Ionicons
                name="sunny"
                size={20}
                color={themeMode === 'light' ? theme.primary : theme.textSecondary}
              />
              <Text
                style={[
                  styles.themeBtnText,
                  { color: themeMode === 'light' ? theme.primary : theme.textSecondary },
                  themeMode === 'light' && styles.themeBtnTextActive,
                ]}
              >
                Light
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 5. Support & Legal */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>SUPPORT & POLICIES</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleSupportContact}
            style={styles.actionRow}
          >
            <View style={styles.actionLeft}>
              <Ionicons name="help-buoy-outline" size={18} color={theme.primary} />
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>Contact Kitchen Support Desk</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </TouchableOpacity>

          <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setIsPolicyOpen(true)}
            style={styles.actionRow}
          >
            <View style={styles.actionLeft}>
              <Ionicons name="document-text-outline" size={18} color={theme.primary} />
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>Cancellation & Public Holiday Policy</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* 6. Sign Out Button */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleSignOutPress}
          style={[styles.signOutBtn, { backgroundColor: theme.errorSurface, borderColor: theme.errorBorder }]}
        >
          <Ionicons name="log-out-outline" size={18} color={theme.error} />
          <Text style={[styles.signOutBtnText, { color: theme.error }]}>Sign Out of Kitchen Co.</Text>
        </TouchableOpacity>

        <View style={styles.footerSpacing} />
      </ScrollView>

      {/* Floor Picker Modal */}
      <FloorPickerModal
        visible={isFloorPickerOpen}
        selectedFloor={currentUser?.deliveryFloor || 'Floor 3 (Reception Pantry)'}
        availableFloors={availableFloors}
        companyName={userCompany?.companyName}
        onSelectFloor={updateDropoffFloor}
        onClose={() => setIsFloorPickerOpen(false)}
      />

      {/* Tax Invoice Modal */}
      <TaxInvoiceModal
        visible={Boolean(selectedInvoice)}
        order={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

      {/* Policy Modal */}
      <CancellationPolicyModal
        visible={isPolicyOpen}
        onClose={() => setIsPolicyOpen(false)}
      />

      {/* Edit Phone Number Modal */}
      <Modal visible={isEditPhoneOpen} transparent animationType="fade" onRequestClose={() => setIsEditPhoneOpen(false)}>
        <View style={styles.phoneModalOverlay}>
          <View style={[styles.phoneModalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary, fontFamily: typography.bodyBold }]}>
                Update Contact Phone
              </Text>
              <TouchableOpacity onPress={() => setIsEditPhoneOpen(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
              Enter your mobile or corporate extension for delivery notifications and driver drop-off alerts.
            </Text>
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              placeholder="+27 82 123 4567"
              placeholderTextColor={theme.textMuted}
              keyboardType="phone-pad"
              style={[styles.phoneTextInput, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
            />
            <View style={styles.modalActionButtons}>
              <TouchableOpacity
                onPress={() => setIsEditPhoneOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={[styles.modalCancelBtnText, { color: theme.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  if (!phoneInput || phoneInput.trim().length < 6) {
                    Alert.alert('Invalid Number', 'Please enter a valid phone number.');
                    return;
                  }
                  await updateUserProfile({ phoneNumber: phoneInput.trim() });
                  setIsEditPhoneOpen(false);
                  Alert.alert('Phone Updated', 'Your contact phone number has been updated.');
                }}
                style={[styles.modalSaveBtn, { backgroundColor: isDark ? '#FFFFFF' : '#121212' }]}
              >
                <Text style={[styles.modalSaveBtnText, { color: isDark ? '#121212' : '#FFFFFF' }]}>Save Number</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  profileCard: {
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
  },
  fullName: {
    fontSize: 18,
    fontWeight: '800',
  },
  emailText: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 0.5,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  phoneLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  phoneValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    marginHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  viewAllLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldRowClickable: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 1,
  },
  lockedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  lockedTagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  changeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  changeActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  themeOptionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  themeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  themeBtnTextActive: {
    fontWeight: '800',
  },
  pantryNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
  },
  pantryNoticeText: {
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
  emptyOrdersText: {
    fontSize: 13,
    fontStyle: 'italic',
    paddingVertical: 8,
    textAlign: 'center',
  },
  orderHistoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  orderLeft: {
    flex: 1,
    paddingRight: 10,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderNumber: {
    fontSize: 14,
    fontWeight: '800',
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  orderDate: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  invoiceLink: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
    textDecorationLine: 'underline',
  },
  orderRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  orderTotal: {
    fontSize: 14,
    fontWeight: '800',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    marginTop: 8,
  },
  signOutBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  footerSpacing: {
    height: 40,
  },
  editPhoneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  editPhoneText: {
    fontSize: 11,
    fontWeight: '700',
  },
  phoneModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  phoneModalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
  },
  phoneTextInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 18,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  modalCancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  modalSaveBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
