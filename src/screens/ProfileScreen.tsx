import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { DeliveryPointPickerModal } from '../components/DeliveryPointPickerModal';
import { customerSite, hasDeliveryChoice, siteDefaultDropoff, siteLabel } from '../utils/deliverySites';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { pickAndUploadAvatar, removeAvatar } from '../services/avatars';
import { customerBenefits, shortDiscount } from '../utils/mealDiscounts';
import { isValidFullName, isValidPhoneNumber } from '../utils/profileFields';
import { COMPANY, COMPANY_ADDRESS_ONE_LINE } from '../config/business';

interface ProfileScreenProps {
  onNavigateToAdmin?: () => void;
  onOpenMessages: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onNavigateToAdmin,
  onOpenMessages,
  onOpenSettings,
  onOpenHelp,
}) => {
  const { theme } = useTheme();
  const { currentUser, updateDeliveryPoint, updateUserProfile, changePassword, signOut } = useAuth();
  const { corporateAccounts, unreadBroadcastCount, personalDiscount, previewCompanyId, setPreviewCompanyId } = useCart();

  const isAdminOrStaff = currentUser?.role === 'admin' || currentUser?.role === 'chef';

  // Modals
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState<boolean>(false);
  const [isEditAccountOpen, setIsEditAccountOpen] = useState<boolean>(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState<boolean>(false);
  const [isFloorPickerOpen, setIsFloorPickerOpen] = useState<boolean>(false);
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState<boolean>(false);
  const [isCompanySimulatorOpen, setIsCompanySimulatorOpen] = useState<boolean>(false);

  // Edit Account form state
  const [editFullName, setEditFullName] = useState<string>('');
  const [editPhone, setEditPhone] = useState<string>('');
  const [editError, setEditError] = useState<string>('');
  const [isSavingAccount, setIsSavingAccount] = useState<boolean>(false);

  // Change Password form state
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string>('');
  const [isSavingPassword, setIsSavingPassword] = useState<boolean>(false);

  const passwordChecks = useMemo(() => {
    const hasMinLength = newPassword.length >= 8;
    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasNumber = /[0-9]/.test(newPassword);
    const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
    return {
      hasMinLength,
      hasUpper,
      hasLower,
      hasNumber,
      hasSpecial,
      isStrong: hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial,
    };
  }, [newPassword]);

  // Customers: the company they are registered with (they can only read their own).
  // Staff: always Your Kitchen Co at its own address; this never changes. "Simulate Company"
  // only previews a client company in Customer View, on this device, and saves nothing.
  const customerCompany = isAdminOrStaff
    ? undefined
    : corporateAccounts.find(
        (c) =>
          c.id === currentUser?.companyId ||
          (currentUser?.companyName && c.companyName === currentUser.companyName) ||
          c.domains.includes(currentUser?.email?.split('@')[1] || '')
      ) || corporateAccounts[0];
  const previewCompany = isAdminOrStaff ? corporateAccounts.find((c) => c.id === previewCompanyId) : undefined;
  const companyLabel = isAdminOrStaff ? COMPANY.legalName : customerCompany?.companyName || currentUser?.companyName || 'Corporate Partner';
  const mySite = isAdminOrStaff ? undefined : customerSite(customerCompany, currentUser?.locationName);
  const siteAddressText = isAdminOrStaff
    ? COMPANY_ADDRESS_ONE_LINE
    : mySite
    ? `${siteLabel(mySite)}\n${mySite.streetAddress}`
    : currentUser?.locationName || customerCompany?.locations[0] || currentUser?.buildingName || 'Not set';
  const floorLabel = currentUser?.deliveryFloor || (mySite ? siteDefaultDropoff(mySite) : '') || '';
  const showDistinctFloor = !isAdminOrStaff && Boolean(floorLabel) && floorLabel !== mySite?.locationName;
  const canChangeDeliveryPoint = !isAdminOrStaff && hasDeliveryChoice(customerCompany);
  const benefits = isAdminOrStaff ? customerBenefits(previewCompany, null) : customerBenefits(customerCompany, personalDiscount);

  // Profile photo: upload, replace or remove
  const [isSavingPhoto, setIsSavingPhoto] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string>('');

  const handleUploadPhoto = async () => {
    if (!currentUser?.id || isSavingPhoto) return;
    setPhotoError('');
    setIsSavingPhoto(true);
    const result = await pickAndUploadAvatar(currentUser.id, currentUser.avatarUrl);
    setIsSavingPhoto(false);
    if (result.status === 'saved') {
      await updateUserProfile({ avatarUrl: result.avatarUrl });
      setIsAvatarModalOpen(false);
    } else if (result.status === 'error') {
      setPhotoError(result.message);
    }
  };

  const handleRemovePhoto = async () => {
    if (!currentUser?.id || isSavingPhoto) return;
    setPhotoError('');
    setIsSavingPhoto(true);
    const removed = await removeAvatar(currentUser.id, currentUser.avatarUrl);
    setIsSavingPhoto(false);
    if (removed) {
      await updateUserProfile({ avatarUrl: undefined });
      setIsAvatarModalOpen(false);
    } else {
      setPhotoError('Your photo could not be removed. Please try again.');
    }
  };

  const openEditAccount = () => {
    setEditFullName(currentUser?.fullName || '');
    setEditPhone(currentUser?.phoneNumber || '');
    setEditError('');
    setIsEditAccountOpen(true);
  };

  const handleSaveAccount = async () => {
    const trimmedName = editFullName.trim();
    const trimmedPhone = editPhone.trim();
    if (!isValidFullName(trimmedName)) {
      setEditError('Please enter your full name (3 to 120 characters).');
      return;
    }
    if (!isValidPhoneNumber(trimmedPhone)) {
      setEditError('Please enter a valid phone number.');
      return;
    }
    setEditError('');
    setIsSavingAccount(true);
    const res = await updateUserProfile({ fullName: trimmedName, phoneNumber: trimmedPhone });
    setIsSavingAccount(false);
    if (!res.ok) {
      setEditError(res.error || 'Could not save your account details.');
      return;
    }
    setIsEditAccountOpen(false);
  };

  const openChangePassword = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setPasswordError('');
    setIsChangePasswordOpen(true);
  };

  const handleSavePassword = async () => {
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!passwordChecks.isStrong) {
      setPasswordError('Password must be 8+ characters with uppercase, lowercase, number, and symbol.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setPasswordError('');
    setIsSavingPassword(true);
    const res = await changePassword(currentPassword, newPassword);
    setIsSavingPassword(false);
    if (!res.ok) {
      setPasswordError(res.error || 'Could not update your password.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setIsChangePasswordOpen(false);
    Alert.alert('Password Updated', 'Your sign-in password has been updated. Other devices have been signed out.');
  };

  const handleConfirmSignOut = async () => {
    setIsSignOutModalOpen(false);
    await signOut();
  };

  // Build Workplace card rows dynamically so dividers appear strictly between rendered rows.
  const workplaceRows: React.ReactNode[] = [
    <View key="company" style={styles.fieldRow} testID="profile-company">
      <View style={styles.fieldLeft}>
        <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
          <Ionicons name="business-outline" size={17} color={theme.textPrimary} />
        </View>
        <View style={styles.fieldTextWrap}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Company</Text>
          <Text style={[styles.fieldValue, { color: theme.textPrimary }]} numberOfLines={1}>
            {companyLabel}
          </Text>
        </View>
      </View>
    </View>,
  ];

  if (isAdminOrStaff) {
    workplaceRows.push(
      <TouchableOpacity
        key="simulate"
        testID="simulate-company"
        activeOpacity={0.75}
        onPress={() => setIsCompanySimulatorOpen(true)}
        style={styles.fieldRow}
      >
        <View style={styles.fieldLeft}>
          <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
            <Ionicons name="eye-outline" size={17} color={theme.textPrimary} />
          </View>
          <View style={styles.fieldTextWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Customer View Preview</Text>
            <Text style={[styles.fieldValue, { color: theme.textPrimary }]} numberOfLines={1}>
              {previewCompany ? previewCompany.companyName : 'No company chosen'}
            </Text>
          </View>
        </View>
        <View style={[styles.smallActionBtn, { backgroundColor: theme.primaryMuted, borderColor: theme.primary, borderWidth: 1 }]}>
          <Text style={[styles.smallActionBtnText, { color: theme.primary }]}>Simulate</Text>
        </View>
      </TouchableOpacity>
    );
  }

  workplaceRows.push(
    <View key="delivery-point" style={styles.fieldRow}>
      <View style={styles.fieldLeft}>
        <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
          <Ionicons name="location-outline" size={17} color={theme.textPrimary} />
        </View>
        <View style={styles.fieldTextWrap}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Delivery Point</Text>
          <Text style={[styles.fieldValue, { color: theme.textPrimary }]} testID="profile-location">
            {siteAddressText}
          </Text>
          {showDistinctFloor ? (
            <Text style={[styles.floorSubValue, { color: theme.primary }]}>
              {floorLabel}
            </Text>
          ) : null}
        </View>
      </View>
      {canChangeDeliveryPoint && (
        <TouchableOpacity
          onPress={() => setIsFloorPickerOpen(true)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Change delivery point"
          style={[styles.smallActionBtn, { backgroundColor: theme.chipBg }]}
          testID="profile-change-delivery-point"
        >
          <Text style={[styles.smallActionBtnText, { color: theme.textPrimary }]}>Change</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  benefits.forEach((benefit) => {
    workplaceRows.push(
      <View key={`benefit-${benefit.label}`} style={styles.fieldRow}>
        <View style={styles.fieldLeft}>
          <View style={[styles.rowIconTile, { backgroundColor: theme.primaryMuted }]}>
            <Ionicons
              name={benefit.label === 'Your Personal Discount' ? 'sparkles-outline' : 'pricetag-outline'}
              size={17}
              color={theme.primary}
            />
          </View>
          <View style={styles.fieldTextWrap}>
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{benefit.label}</Text>
            <Text style={[styles.fieldValue, { color: theme.primary, fontWeight: '700' }]}>{benefit.detail}</Text>
          </View>
        </View>
      </View>
    );
  });

  const identityBadgeText =
    currentUser?.role === 'admin'
      ? 'Kitchen Admin'
      : currentUser?.role === 'chef'
      ? 'Kitchen Team'
      : companyLabel;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={[styles.headerBar, { borderBottomColor: theme.surfaceBorder }]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Profile</Text>
        {isAdminOrStaff && onNavigateToAdmin && (
          <TouchableOpacity
            onPress={onNavigateToAdmin}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={[styles.adminCommandPill, { backgroundColor: theme.brandGold }]}
          >
            <Text style={[styles.adminCommandPillText, { color: theme.onBrandGold }]}>Admin</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* 1. Identity Card */}
        <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.profileHeaderRow}>
            <TouchableOpacity
              onPress={() => {
                setPhotoError('');
                setIsAvatarModalOpen(true);
              }}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              style={[styles.avatarCircle, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorderLight }]}
            >
              <ProfileAvatar
                avatarUrl={currentUser?.avatarUrl}
                name={currentUser?.fullName}
                email={currentUser?.email}
                size={64}
              />
              <View style={[styles.cameraBadge, { backgroundColor: theme.primary }]}>
                <Ionicons name="camera" size={11} color={theme.textInverse} />
              </View>
            </TouchableOpacity>

            <View style={styles.profileInfo}>
              <Text style={[styles.fullName, { color: theme.textPrimary }]} numberOfLines={1}>
                {currentUser?.fullName || 'Your Account'}
              </Text>
              <Text style={[styles.emailText, { color: theme.textSecondary }]} numberOfLines={1}>
                {currentUser?.email || ''}
              </Text>
              {currentUser?.phoneNumber ? (
                <Text style={[styles.phoneText, { color: theme.textMuted }]} numberOfLines={1}>
                  {currentUser.phoneNumber}
                </Text>
              ) : null}

              <View style={[styles.roleBadge, { backgroundColor: theme.subtleFillStrong }]}>
                <Text style={[styles.roleBadgeText, { color: theme.primary }]} numberOfLines={1}>
                  {identityBadgeText}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              testID="edit-account-button"
              onPress={openEditAccount}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Edit account details"
              style={[styles.smallActionBtn, { backgroundColor: theme.chipBg }]}
            >
              <Text style={[styles.smallActionBtnText, { color: theme.textPrimary }]}>Edit</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Workplace Delivery Section */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>WORKPLACE DELIVERY</Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            {workplaceRows.map((row, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />}
                {row}
              </React.Fragment>
            ))}
          </View>
          {!isAdminOrStaff && (
            <Text style={[styles.sectionFootnote, { color: theme.textMuted }]}>
              To change your assigned company, contact the kitchen desk.
            </Text>
          )}
        </View>

        {/* 3. Account & Support Grouped List */}
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>ACCOUNT &amp; SUPPORT</Text>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <TouchableOpacity
              activeOpacity={0.7}
              testID="open-kitchen-messages"
              accessibilityRole="button"
              onPress={onOpenMessages}
              style={styles.menuNavRow}
            >
              <View style={styles.fieldLeft}>
                <View style={[styles.rowIconTile, { backgroundColor: theme.primaryMuted }]}>
                  <Ionicons name="chatbubbles-outline" size={17} color={theme.primary} />
                </View>
                <View style={styles.fieldTextWrap}>
                  <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Kitchen Messages</Text>
                  <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                    Delivery updates and kitchen announcements
                  </Text>
                </View>
              </View>
              <View style={styles.navTrailing}>
                {unreadBroadcastCount > 0 ? (
                  <View style={[styles.unreadBadge, { backgroundColor: theme.error }]}>
                    <Text style={styles.unreadBadgeText}>{unreadBroadcastCount} New</Text>
                  </View>
                ) : null}
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

            <TouchableOpacity
              testID="open-change-password"
              onPress={openChangePassword}
              style={styles.menuNavRow}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <View style={styles.fieldLeft}>
                <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
                  <Ionicons name="lock-closed-outline" size={17} color={theme.textPrimary} />
                </View>
                <View style={styles.fieldTextWrap}>
                  <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Change Password</Text>
                  <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                    Update your sign-in password
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

            <TouchableOpacity
              testID="open-settings"
              onPress={onOpenSettings}
              style={styles.menuNavRow}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <View style={styles.fieldLeft}>
                <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
                  <Ionicons name="settings-outline" size={17} color={theme.textPrimary} />
                </View>
                <View style={styles.fieldTextWrap}>
                  <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Settings</Text>
                  <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                    Notifications and appearance
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

            <TouchableOpacity
              testID="open-help"
              onPress={onOpenHelp}
              style={styles.menuNavRow}
              activeOpacity={0.7}
              accessibilityRole="button"
            >
              <View style={styles.fieldLeft}>
                <View style={[styles.rowIconTile, { backgroundColor: theme.chipBg }]}>
                  <Ionicons name="help-circle-outline" size={17} color={theme.textPrimary} />
                </View>
                <View style={styles.fieldTextWrap}>
                  <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Help &amp; Support</Text>
                  <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                    Order issues, cutoff policy, and support
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 4. Restrained iOS-Style Sign Out Row */}
        <TouchableOpacity
          testID="sign-out-button"
          onPress={() => setIsSignOutModalOpen(true)}
          activeOpacity={0.75}
          accessibilityRole="button"
          style={[styles.signOutButton, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <Ionicons name="log-out-outline" size={18} color={theme.error} />
          <Text style={[styles.signOutButtonText, { color: theme.error }]}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* MODAL 1: PROFILE PHOTO */}
      <Modal visible={isAvatarModalOpen} transparent animationType="fade" onRequestClose={() => setIsAvatarModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Profile Photo</Text>
            <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
              Choose a photo from your phone. It is cropped to a square and only you and Kitchen Co. admins can see it.
            </Text>

            <View style={styles.photoPreview}>
              <ProfileAvatar
                avatarUrl={currentUser?.avatarUrl}
                name={currentUser?.fullName}
                email={currentUser?.email}
                size={96}
              />
            </View>

            {photoError ? (
              <Text style={[styles.photoErrorText, { color: theme.error }]}>{photoError}</Text>
            ) : null}

            <TouchableOpacity
              testID="upload-photo"
              disabled={isSavingPhoto}
              onPress={handleUploadPhoto}
              style={[styles.modalCloseBtn, { backgroundColor: theme.primary, opacity: isSavingPhoto ? 0.6 : 1 }]}
            >
              <Text style={[styles.modalCloseBtnText, { color: theme.textInverse }]}>
                {isSavingPhoto ? 'Saving…' : currentUser?.avatarUrl ? 'Choose a New Photo' : 'Upload a Photo'}
              </Text>
            </TouchableOpacity>

            {currentUser?.avatarUrl ? (
              <TouchableOpacity
                testID="remove-photo"
                disabled={isSavingPhoto}
                onPress={handleRemovePhoto}
                style={[styles.photoSecondaryBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={[styles.photoSecondaryBtnText, { color: theme.error }]}>Remove Photo</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              disabled={isSavingPhoto}
              onPress={() => setIsAvatarModalOpen(false)}
              style={[styles.photoSecondaryBtn, { borderColor: theme.surfaceBorder }]}
            >
              <Text style={[styles.photoSecondaryBtnText, { color: theme.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MODAL 2: EDIT ACCOUNT (FULL NAME & PHONE NUMBER) */}
      <Modal visible={isEditAccountOpen} transparent animationType="slide" onRequestClose={() => setIsEditAccountOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetOverlay}
        >
          <View style={[styles.sheetCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
            <View style={[styles.sheetGrabber, { backgroundColor: theme.surfaceBorderLight }]} />
            <View style={styles.sheetHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Edit Account</Text>
              <TouchableOpacity
                onPress={() => setIsEditAccountOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Close"
                style={[styles.sheetCloseBtn, { backgroundColor: theme.surface }]}
              >
                <Ionicons name="close" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {editError ? (
              <View style={[styles.inlineErrorBox, { backgroundColor: theme.errorSurface, borderColor: theme.errorBorder }]}>
                <Ionicons name="alert-circle" size={16} color={theme.error} />
                <Text style={[styles.inlineErrorText, { color: theme.error }]}>{editError}</Text>
              </View>
            ) : null}

            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>Full Name</Text>
              <TextInput
                testID="edit-fullname-input"
                value={editFullName}
                onChangeText={setEditFullName}
                placeholder="Your full name"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="words"
                textContentType="name"
                style={[styles.formInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>Phone Number</Text>
              <TextInput
                testID="edit-phone-input"
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="+27 82 123 4567"
                placeholderTextColor={theme.textMuted}
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                style={[styles.formInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
              />
            </View>

            <TouchableOpacity
              testID="save-account-button"
              disabled={isSavingAccount}
              onPress={handleSaveAccount}
              style={[styles.sheetPrimaryBtn, { backgroundColor: theme.primary, opacity: isSavingAccount ? 0.6 : 1 }]}
            >
              {isSavingAccount ? (
                <ActivityIndicator color={theme.textInverse} />
              ) : (
                <Text style={[styles.sheetPrimaryBtnText, { color: theme.textInverse }]}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL 3: CHANGE PASSWORD */}
      <Modal visible={isChangePasswordOpen} transparent animationType="slide" onRequestClose={() => setIsChangePasswordOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.sheetOverlay}
        >
          <View style={[styles.sheetCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
            <View style={[styles.sheetGrabber, { backgroundColor: theme.surfaceBorderLight }]} />
            <View style={styles.sheetHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Change Password</Text>
              <TouchableOpacity
                onPress={() => setIsChangePasswordOpen(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityLabel="Close"
                style={[styles.sheetCloseBtn, { backgroundColor: theme.surface }]}
              >
                <Ionicons name="close" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {passwordError ? (
              <View style={[styles.inlineErrorBox, { backgroundColor: theme.errorSurface, borderColor: theme.errorBorder }]}>
                <Ionicons name="alert-circle" size={16} color={theme.error} />
                <Text style={[styles.inlineErrorText, { color: theme.error }]}>{passwordError}</Text>
              </View>
            ) : null}

            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>Current Password</Text>
              <TextInput
                testID="current-password-input"
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Your current password"
                placeholderTextColor={theme.textMuted}
                secureTextEntry={!showNewPassword}
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                accessibilityLabel="Current password"
                style={[styles.formInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>New Password</Text>
              <View style={[styles.passwordInputRow, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                <TextInput
                  testID="new-password-input"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Minimum 8 characters"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showNewPassword}
                  autoCapitalize="none"
                  textContentType="newPassword"
                  style={[styles.passwordTextInput, { color: theme.textPrimary }]}
                />
                <TouchableOpacity
                  onPress={() => setShowNewPassword((v) => !v)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityLabel={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  <Ionicons
                    name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={theme.textMuted}
                  />
                </TouchableOpacity>
              </View>
              <View style={styles.criteriaGrid}>
                <Text style={[styles.criteriaItem, { color: passwordChecks.hasMinLength ? theme.success : theme.textMuted }]}>
                  {passwordChecks.hasMinLength ? '✓' : '○'} 8+ chars
                </Text>
                <Text style={[styles.criteriaItem, { color: passwordChecks.hasUpper ? theme.success : theme.textMuted }]}>
                  {passwordChecks.hasUpper ? '✓' : '○'} Uppercase
                </Text>
                <Text style={[styles.criteriaItem, { color: passwordChecks.hasLower ? theme.success : theme.textMuted }]}>
                  {passwordChecks.hasLower ? '✓' : '○'} Lowercase
                </Text>
                <Text style={[styles.criteriaItem, { color: passwordChecks.hasNumber ? theme.success : theme.textMuted }]}>
                  {passwordChecks.hasNumber ? '✓' : '○'} Number
                </Text>
                <Text style={[styles.criteriaItem, { color: passwordChecks.hasSpecial ? theme.success : theme.textMuted }]}>
                  {passwordChecks.hasSpecial ? '✓' : '○'} Symbol
                </Text>
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.formLabel, { color: theme.textSecondary }]}>Confirm New Password</Text>
              <TextInput
                testID="confirm-password-input"
                value={confirmNewPassword}
                onChangeText={setConfirmNewPassword}
                placeholder="Re-enter new password"
                placeholderTextColor={theme.textMuted}
                secureTextEntry={!showNewPassword}
                autoCapitalize="none"
                textContentType="newPassword"
                style={[styles.formInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
              />
            </View>

            <TouchableOpacity
              testID="save-password-button"
              disabled={isSavingPassword}
              onPress={handleSavePassword}
              style={[styles.sheetPrimaryBtn, { backgroundColor: theme.primary, opacity: isSavingPassword ? 0.6 : 1 }]}
            >
              {isSavingPassword ? (
                <ActivityIndicator color={theme.textInverse} />
              ) : (
                <Text style={[styles.sheetPrimaryBtnText, { color: theme.textInverse }]}>Update Password</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Site and floor picker */}
      <DeliveryPointPickerModal
        visible={isFloorPickerOpen}
        company={customerCompany}
        currentLocationName={currentUser?.locationName}
        currentFloor={currentUser?.deliveryFloor}
        onSave={updateDeliveryPoint}
        onClose={() => setIsFloorPickerOpen(false)}
      />

      {/* Staff-only Simulate Company modal */}
      <Modal
        visible={isCompanySimulatorOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCompanySimulatorOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder, maxWidth: 400 }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Simulate Corporate Partner</Text>
            <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
              Preview Customer View as one company: its messages, discounts and delivery fee. Your own account stays at {COMPANY.legalName}.
            </Text>

            <ScrollView style={{ width: '100%', maxHeight: 300, marginBottom: 14 }} contentContainerStyle={{ gap: 8 }}>
              {corporateAccounts.map((comp) => {
                const isSelected = previewCompanyId === comp.id;
                return (
                  <TouchableOpacity
                    key={comp.id}
                    testID={`simulate-company-${comp.id}`}
                    activeOpacity={0.8}
                    onPress={() => {
                      setPreviewCompanyId(isSelected ? null : comp.id);
                      setIsCompanySimulatorOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      backgroundColor: isSelected ? theme.primaryMuted : theme.surface,
                      borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: isSelected ? theme.primary : theme.textPrimary }} numberOfLines={1}>
                        {comp.companyName}
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={1}>
                        {comp.locations.length} {comp.locations.length === 1 ? 'location' : 'locations'} •{' '}
                        {comp.discountValue ? `${shortDiscount(comp.discountType, comp.discountValue)} Off` : 'No discount'}
                      </Text>
                    </View>
                    {isSelected && <Ionicons name="checkmark-circle" size={18} color={theme.primary} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {previewCompanyId && (
              <TouchableOpacity
                onPress={() => {
                  setPreviewCompanyId(null);
                  setIsCompanySimulatorOpen(false);
                }}
                style={{ marginBottom: 10, paddingVertical: 6 }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>Stop previewing</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setIsCompanySimulatorOpen(false)}
              style={[styles.modalCloseBtn, { backgroundColor: theme.chipBg, borderWidth: 1, borderColor: theme.surfaceBorder }]}
            >
              <Text style={[styles.modalCloseBtnText, { color: theme.textPrimary }]}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal
        visible={isSignOutModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsSignOutModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.confirmModalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.confirmModalIcon, { backgroundColor: theme.errorSurface }]}>
              <Ionicons name="log-out-outline" size={28} color={theme.error} />
            </View>
            <Text style={[styles.confirmModalTitle, { color: theme.textPrimary }]}>
              Sign Out of Kitchen Co.
            </Text>
            <Text style={[styles.confirmModalDesc, { color: theme.textSecondary }]}>
              Are you sure you want to sign out? You will need to sign in again to place orders and view your deliveries.
            </Text>
            <View style={styles.confirmModalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsSignOutModalOpen(false)}
                activeOpacity={0.8}
                style={[styles.confirmModalCancelBtn, { borderColor: theme.surfaceBorder, backgroundColor: theme.chipBg }]}
              >
                <Text style={[styles.confirmModalCancelText, { color: theme.textPrimary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmSignOut}
                activeOpacity={0.8}
                style={[styles.confirmModalActionBtn, { backgroundColor: theme.error }]}
              >
                <Text style={styles.confirmModalActionText}>Sign Out</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: typography.heading,
  },
  adminCommandPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  adminCommandPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
    paddingTop: 14,
    gap: 20,
  },
  sectionBlock: {
    gap: 8,
  },
  profileCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
    marginLeft: 14,
    marginRight: 8,
  },
  fullName: {
    fontSize: 17,
    fontWeight: '700',
  },
  emailText: {
    fontSize: 13,
    marginTop: 2,
  },
  phoneText: {
    fontSize: 12,
    marginTop: 2,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 6,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginLeft: 4,
  },
  sectionFootnote: {
    fontSize: 12,
    lineHeight: 16,
    marginLeft: 4,
  },
  rowIconTile: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: 10,
  },
  fieldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  fieldTextWrap: {
    marginLeft: 12,
    flex: 1,
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
    lineHeight: 19,
  },
  floorSubValue: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  smallActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    flexShrink: 0,
  },
  smallActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardDivider: {
    height: 1,
    marginVertical: 8,
  },
  menuNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    paddingVertical: 6,
    gap: 8,
  },
  menuNavTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  menuNavSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  navTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  unreadBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  signOutButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: typography.heading,
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 4,
    marginBottom: 16,
    textAlign: 'center',
    lineHeight: 17,
  },
  photoPreview: {
    alignItems: 'center',
    marginBottom: 16,
  },
  photoErrorText: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  photoSecondaryBtn: {
    width: '100%',
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  photoSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalCloseBtn: {
    width: '100%',
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  sheetGrabber: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  formGroup: {
    marginBottom: 14,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  formInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    gap: 8,
  },
  passwordTextInput: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  criteriaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  criteriaItem: {
    fontSize: 11,
    fontWeight: '600',
  },
  sheetPrimaryBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  sheetPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  confirmModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  confirmModalIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  confirmModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: typography.heading,
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmModalDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 20,
  },
  confirmModalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  confirmModalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmModalCancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  confirmModalActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmModalActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
