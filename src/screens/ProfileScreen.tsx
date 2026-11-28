import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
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
import { COMPANY, COMPANY_ADDRESS_ONE_LINE } from '../config/business';

interface ProfileScreenProps {
  onNavigateToOrders?: () => void;
  onNavigateToHistory?: () => void;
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
  const { currentUser, updateDeliveryPoint, updateUserProfile, signOut } = useAuth();
  const { corporateAccounts, unreadBroadcastCount, personalDiscount, previewCompanyId, setPreviewCompanyId } = useCart();

  const isAdminOrStaff = currentUser?.role === 'admin' || currentUser?.role === 'chef';

  // Modals
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState<boolean>(false);
  const [isFloorPickerOpen, setIsFloorPickerOpen] = useState<boolean>(false);
  const [isSignOutModalOpen, setIsSignOutModalOpen] = useState<boolean>(false);
  const [isCompanySimulatorOpen, setIsCompanySimulatorOpen] = useState<boolean>(false);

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
  // The customer's site with its full street address, exactly as admins set it.
  const mySite = isAdminOrStaff ? undefined : customerSite(customerCompany, currentUser?.locationName);
  const locationLabel = isAdminOrStaff
    ? COMPANY_ADDRESS_ONE_LINE
    : mySite
    ? `${siteLabel(mySite)}\n${mySite.streetAddress}`
    : currentUser?.locationName || customerCompany?.locations[0] || currentUser?.buildingName || '';
  const canChangeDeliveryPoint = hasDeliveryChoice(customerCompany);
  // Only the meal benefits that apply; none at all when there are none. Staff see those of
  // the company they are previewing, as its customers would.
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

  const handleSignOutPress = () => {
    setIsSignOutModalOpen(true);
  };

  const handleConfirmSignOut = async () => {
    setIsSignOutModalOpen(false);
    await signOut();
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* Top Header */}
      <View style={[styles.headerBar, { borderBottomColor: theme.surfaceBorder }]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Profile & Workplace</Text>
        {(currentUser?.role === 'admin' || currentUser?.role === 'chef') && onNavigateToAdmin && (
          <TouchableOpacity
            onPress={onNavigateToAdmin}
            style={[styles.adminCommandPill, { backgroundColor: theme.brandGold }]}
          >
            <Text style={[styles.adminCommandPillText, { color: theme.onBrandGold }]}>⚙️ Admin</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* 1. Header Profile & Avatar Card */}
        <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.profileHeaderRow}>
            {/* Avatar with edit badge */}
            <TouchableOpacity
              onPress={() => {
                setPhotoError('');
                setIsAvatarModalOpen(true);
              }}
              activeOpacity={0.8}
              accessibilityLabel="Change profile photo"
              style={[styles.avatarCircle, { backgroundColor: theme.chipBg, borderColor: theme.brandGold }]}
            >
              <ProfileAvatar
                avatarUrl={currentUser?.avatarUrl}
                name={currentUser?.fullName}
                email={currentUser?.email}
                size={64}
              />
              <View style={[styles.cameraBadge, { backgroundColor: theme.primary }]}>
                <Ionicons name="camera" size={10} color={theme.textInverse} />
              </View>
            </TouchableOpacity>

            <View style={styles.profileInfo}>
              <Text style={[styles.fullName, { color: theme.textPrimary }]}>
                {currentUser?.fullName || 'Corporate Client'}
              </Text>
              <Text style={[styles.emailText, { color: theme.textSecondary }]}>
                {currentUser?.email || 'client@example.com'}
              </Text>

              <View style={[styles.roleBadge, { backgroundColor: theme.subtleFillStrong }]}>
                <Text style={[styles.roleBadgeText, { color: theme.primary }]}>
                  {currentUser?.role === 'admin' ? 'Executive Kitchen Admin' : currentUser?.role === 'chef' ? 'Head Chef Ops' : 'Corporate Gourmet Client'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 2. Kitchen Messages (one-way, opens its own page) */}
        <TouchableOpacity
          activeOpacity={0.8}
          testID="open-kitchen-messages"
          accessibilityRole="button"
          onPress={onOpenMessages}
          style={[styles.card, styles.messagesBannerCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <View style={styles.messagesBannerLeft}>
            <View style={[styles.msgIconBadge, { backgroundColor: theme.primaryMuted }]}>
              <Ionicons name="chatbubbles-outline" size={20} color={theme.primary} />
            </View>
            <View style={{ marginLeft: 12, flex: 1, minWidth: 0 }}>
              <Text style={[styles.messagesBannerTitle, { color: theme.textPrimary }]}>
                Kitchen Messages
              </Text>
              <Text style={[styles.messagesBannerSubtitle, { color: theme.textSecondary }]}>
                One-way operational updates from head kitchen
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0, marginLeft: 8 }}>
            {unreadBroadcastCount > 0 ? (
              <View style={[styles.unreadBadge, { backgroundColor: theme.error, marginRight: 8 }]}>
                <Text style={styles.unreadBadgeText}>{unreadBroadcastCount} New</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </View>
        </TouchableOpacity>

        {/* 3. Designated Drop-off Point & Workplace Info */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>DESIGNATED DROP-OFF POINT &amp; WORKPLACE</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          {/* Company: read only. Only an admin can move a customer (Admin > Users > Change Company);
              staff are always at Your Kitchen Co. */}
          <View style={styles.fieldRow} testID="profile-company">
            <View style={styles.fieldLeft}>
              <Ionicons name="business-outline" size={18} color={theme.textPrimary} />
              <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Assigned Company</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary }]} numberOfLines={1}>
                  {companyLabel}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

          {/* Staff only: preview a client company in Customer View. Changes nothing saved. */}
          {isAdminOrStaff && (
            <>
              <TouchableOpacity
                testID="simulate-company"
                activeOpacity={0.75}
                onPress={() => setIsCompanySimulatorOpen(true)}
                style={styles.fieldRow}
              >
                <View style={styles.fieldLeft}>
                  <Ionicons name="eye-outline" size={18} color={theme.textPrimary} />
                  <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Customer View Preview</Text>
                    <Text style={[styles.fieldValue, { color: theme.textPrimary }]} numberOfLines={1}>
                      {previewCompany ? previewCompany.companyName : 'No company chosen'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.smallActionBtn, { backgroundColor: theme.primaryMuted, borderColor: theme.primary, borderWidth: 1 }]}>
                  <Text style={[styles.smallActionBtnText, { color: theme.primary }]}>Simulate Company</Text>
                </View>
              </TouchableOpacity>
              <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />
            </>
          )}

          {/* Delivery Location Address */}
          <View style={styles.fieldRow}>
            <View style={styles.fieldLeft}>
              <Ionicons name="location-outline" size={18} color={theme.textPrimary} />
              <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Drop-off Location</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary }]} testID="profile-location">
                  {locationLabel || 'Not set'}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

          {/* Meal benefits: only those that apply. Nothing is shown when there are none. */}
          {benefits.map((benefit) => (
            <React.Fragment key={benefit.label}>
              <View style={styles.fieldRow}>
                <View style={styles.fieldLeft}>
                  <Ionicons
                    name={benefit.label === 'Your Personal Discount' ? 'person-circle-outline' : 'pricetag-outline'}
                    size={18}
                    color={theme.primary}
                  />
                  <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{benefit.label}</Text>
                    <Text style={[styles.fieldValue, { color: theme.primary, fontWeight: '700' }]}>{benefit.detail}</Text>
                  </View>
                </View>
              </View>
              <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />
            </React.Fragment>
          ))}

          {/* Delivery Floor (Editable). Customers only: staff are at Your Kitchen Co. */}
          {!isAdminOrStaff && (
          <View style={styles.fieldRow}>
            <View style={styles.fieldLeft}>
              <Ionicons name="layers-outline" size={18} color={theme.textPrimary} />
              <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Pantry / Floor Drop-off Point</Text>
                <Text style={[styles.fieldValue, { color: theme.textPrimary }]}>
                  {currentUser?.deliveryFloor || (mySite ? siteDefaultDropoff(mySite) : '') || 'Not set'}
                </Text>
              </View>
            </View>
            {canChangeDeliveryPoint && (
              <TouchableOpacity
                onPress={() => setIsFloorPickerOpen(true)}
                style={[styles.smallActionBtn, { backgroundColor: theme.chipBg }]}
                testID="profile-change-delivery-point"
              >
                <Text style={[styles.smallActionBtnText, { color: theme.textPrimary }]}>Change</Text>
              </TouchableOpacity>
            )}
          </View>
          )}
        </View>

        {/* 4. Settings & Help (each opens its own page) */}
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>SETTINGS &amp; HELP</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <TouchableOpacity testID="open-settings" onPress={onOpenSettings} style={styles.menuNavRow} activeOpacity={0.7} accessibilityRole="button">
            <View style={styles.fieldLeft}>
              <Ionicons name="settings-outline" size={18} color={theme.textPrimary} />
              <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Settings</Text>
                <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                  Push notifications, dark mode and brand theme
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>

          <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

          <TouchableOpacity testID="open-help" onPress={onOpenHelp} style={styles.menuNavRow} activeOpacity={0.7} accessibilityRole="button">
            <View style={styles.fieldLeft}>
              <Ionicons name="help-circle-outline" size={18} color={theme.textPrimary} />
              <View style={{ marginLeft: 10, flex: 1, minWidth: 0 }}>
                <Text style={[styles.menuNavTitle, { color: theme.textPrimary }]}>Help &amp; Support</Text>
                <Text style={[styles.menuNavSubtitle, { color: theme.textSecondary }]}>
                  Report a problem, cancellation policy, contact the kitchen desk
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity
          onPress={handleSignOutPress}
          activeOpacity={0.8}
          style={[styles.signOutButton, { borderColor: theme.error, backgroundColor: theme.errorSurface }]}
        >
          <Ionicons name="log-out-outline" size={18} color={theme.error} />
          <Text style={[styles.signOutButtonText, { color: theme.error }]}>Sign Out of Kitchen Co.</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ═══════════════════════════════════════════════
          MODAL 1: PROFILE PHOTO
         ═══════════════════════════════════════════════ */}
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

      {/* Site and floor picker: choices come from the company's record only */}
      <DeliveryPointPickerModal
        visible={isFloorPickerOpen}
        company={customerCompany}
        currentLocationName={currentUser?.locationName}
        currentFloor={currentUser?.deliveryFloor}
        onSave={updateDeliveryPoint}
        onClose={() => setIsFloorPickerOpen(false)}
      />

      {/* ═══════════════════════════════════════════════
          MODAL 3B: SIMULATE COMPANY (STAFF ONLY). A preview on this device: it changes what
          Customer View shows (messages, discounts, delivery fee), never the staff profile.
         ═══════════════════════════════════════════════ */}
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
                        🏢 {comp.companyName}
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.textSecondary }} numberOfLines={1}>
                        📍 {comp.locations.length} {comp.locations.length === 1 ? 'location' : 'locations'} •{' '}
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
                style={{ marginBottom: 10 }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700' }}>Stop previewing</Text>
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

      {/* ═══════════════════════════════════════════════
          MODAL 4: SIGN OUT CONFIRMATION (WEB & NATIVE)
         ═══════════════════════════════════════════════ */}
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
              Are you sure you want to sign out? You will need to sign in again to place orders and manage your workplace meal deliveries.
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
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  adminCommandPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
    paddingTop: 12,
    gap: 16,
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
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  fullName: {
    fontSize: 17,
    fontWeight: '700',
  },
  emailText: {
    fontSize: 12,
    marginTop: 2,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 6,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  messagesBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  messagesBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  msgIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  messagesBannerSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 4,
    marginBottom: -8,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  fieldLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '500',
  },
  fieldValue: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  smallActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  smallActionBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDivider: {
    height: 1,
    marginVertical: 10,
  },
  menuNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  menuNavTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  menuNavSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    gap: 8,
    marginTop: 8,
  },
  signOutButtonText: {
    fontSize: 13,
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
    height: 42,
    borderRadius: 21,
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
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtnText: {
    fontSize: 13,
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
    textAlign: 'center',
    marginBottom: 8,
  },
  confirmModalDesc: {
    fontSize: 13,
    lineHeight: 18,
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
  unreadBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
