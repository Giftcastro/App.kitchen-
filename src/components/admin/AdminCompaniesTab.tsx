import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { CorporateAccount } from '../../types';
import {
  adminUpdateCompanyInDb,
  sendBroadcastMessageToDb,
} from '../../services/supabaseDataService';

interface ExtendedCompany extends CorporateAccount {
  isActive?: boolean;
  billingEmail?: string;
  mealSubsidyAmount?: number;
  deliveryFeeMode?: 'free' | 'flat' | 'distance';
  flatFeeAmount?: number;
}

export const AdminCompaniesTab: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { corporateAccounts, addCorporateAccount, updateCorporateAccountDiscount, refreshBroadcasts } = useCart();

  // Local state initialized from corporateAccounts with fallback extensions
  const [companies, setCompanies] = useState<ExtendedCompany[]>(() =>
    corporateAccounts.map((c) => ({
      ...c,
      isActive: true,
      billingEmail: `accounts@${c.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.za`,
      mealSubsidyAmount: 0.0,
      deliveryFeeMode: 'distance',
      flatFeeAmount: 0.0,
    }))
  );

  useEffect(() => {
    if (corporateAccounts.length > 0) {
      setCompanies(corporateAccounts.map((c) => ({
        ...c,
        isActive: true,
        billingEmail: `accounts@${c.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.za`,
        mealSubsidyAmount: 0.0,
        deliveryFeeMode: 'distance',
        flatFeeAmount: 0.0,
      })));
    }
  }, [corporateAccounts]);

  // Financials Modal
  const [isFinancialsModalOpen, setIsFinancialsModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<ExtendedCompany | null>(null);
  const [subsidyInput, setSubsidyInput] = useState('');
  const [discountTypeInput, setDiscountTypeInput] = useState<'percentage' | 'fixed_zar' | 'none'>('percentage');
  const [discountValInput, setDiscountValInput] = useState('');

  // Delivery Fee Modal
  const [isDeliveryFeeModalOpen, setIsDeliveryFeeModalOpen] = useState(false);
  const [flatFeeInput, setFlatFeeInput] = useState('20.00');

  // Add Company Modal
  const [isAddCompanyModalOpen, setIsAddCompanyModalOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newBillingEmail, setNewBillingEmail] = useState('');
  const [newLocationAddress, setNewLocationAddress] = useState('');
  const [newDistanceKm, setNewDistanceKm] = useState('10.0');

  // Open Financials Modal
  const handleOpenFinancials = (company: ExtendedCompany) => {
    setEditingCompany(company);
    setSubsidyInput(String(company.mealSubsidyAmount ?? 0));
    setDiscountTypeInput((company.discountType as any) || 'percentage');
    setDiscountValInput(String(company.discountValue ?? 10));
    setIsFinancialsModalOpen(true);
  };

  // Save Financials & Broadcast Alert to Company members
  const handleSaveFinancials = async () => {
    if (!editingCompany) return;
    const subsidy = parseFloat(subsidyInput) || 0;
    const discountVal = parseFloat(discountValInput) || 0;

    const updatedCompanies = companies.map((c) => {
      if (c.id === editingCompany.id) {
        return {
          ...c,
          mealSubsidyAmount: subsidy,
          discountType: discountTypeInput === 'none' ? undefined : discountTypeInput,
          discountValue: discountTypeInput === 'none' ? 0 : discountVal,
        };
      }
      return c;
    });

    setCompanies(updatedCompanies);
    setIsFinancialsModalOpen(false);

    // Persist discount & financials to Supabase DB
    const effectiveType = discountTypeInput === 'fixed_zar' ? 'fixed_zar' : 'percentage';
    const effectiveVal = discountTypeInput === 'none' ? 0 : discountVal;
    await updateCorporateAccountDiscount(editingCompany.id, effectiveType, effectiveVal);

    const discountSummary =
      discountTypeInput === 'percentage'
        ? `${discountVal}% order discount`
        : discountTypeInput === 'fixed_zar'
        ? `R${discountVal.toFixed(2)} order discount`
        : 'no discount';

    // Dispatch live broadcast alert to company members in Supabase
    await sendBroadcastMessageToDb(
      `Updated Corporate Meal Benefits — ${editingCompany.companyName}`,
      `Per-Meal Subsidy: R${subsidy.toFixed(2)} • Corporate Discount: ${discountSummary}. Automatically applied at checkout.`,
      editingCompany.companyName
    );
    await refreshBroadcasts();

    Alert.alert(
      'Financials Updated & Broadcast Dispatched 📢',
      `Corporate benefit updated for ${editingCompany.companyName}:\n• Per-Meal Subsidy: R${subsidy.toFixed(2)}\n• Corporate Discount: ${discountSummary}\n\n✓ An alert notification has been sent to all registered staff members of ${editingCompany.companyName} announcing their updated meal benefits!`,
      [{ text: 'OK' }]
    );
  };

  // Open Delivery Fee Modal
  const handleOpenDeliveryFee = (company: ExtendedCompany) => {
    setEditingCompany(company);
    setFlatFeeInput(String(company.flatFeeAmount || 20.0));
    setIsDeliveryFeeModalOpen(true);
  };

  const handleSelectDeliveryFeeMode = async (mode: 'free' | 'flat' | 'distance') => {
    if (!editingCompany) return;
    const flat = mode === 'flat' ? parseFloat(flatFeeInput) || 20.0 : 0;

    setCompanies((prev) =>
      prev.map((c) =>
        c.id === editingCompany.id ? { ...c, deliveryFeeMode: mode, flatFeeAmount: flat } : c
      )
    );
    setIsDeliveryFeeModalOpen(false);

    await adminUpdateCompanyInDb(editingCompany.id, {
      distanceKm: mode === 'free' ? 0 : editingCompany.distanceKm,
    });

    const summary =
      mode === 'free'
        ? 'Free Delivery'
        : mode === 'flat'
        ? `Flat Fee of R${flat.toFixed(2)}`
        : `Distance Tiers (${editingCompany.distanceKm.toFixed(1)} km)`;

    Alert.alert('Delivery Fee Updated', `${editingCompany.companyName} delivery setting updated to: ${summary}.`);
  };

  // Toggle Suspend / Activate
  const handleToggleSuspend = (company: ExtendedCompany) => {
    const isCurrentlyActive = company.isActive !== false;
    Alert.alert(
      isCurrentlyActive ? 'Suspend Corporate Account?' : 'Reactivate Corporate Account?',
      isCurrentlyActive
        ? `Suspend ${company.companyName}? Its delivery pantries will no longer appear for new registrations and employee checkouts will be blocked.`
        : `Reactivate ${company.companyName} for orders and registrations?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isCurrentlyActive ? 'Suspend Company' : 'Reactivate',
          style: isCurrentlyActive ? 'destructive' : 'default',
          onPress: async () => {
            setCompanies((prev) =>
              prev.map((c) => (c.id === company.id ? { ...c, isActive: !isCurrentlyActive } : c))
            );
            await adminUpdateCompanyInDb(company.id, { isActive: !isCurrentlyActive });
          },
        },
      ]
    );
  };

  // Add Company
  const handleAddCompany = async () => {
    if (!newCompanyName.trim()) {
      Alert.alert('Error', 'Please enter a valid company name.');
      return;
    }
    const cleanDomain = `${newCompanyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.za`;
    const cleanLoc = newLocationAddress.trim() || 'Head Office Reception';
    const dist = parseFloat(newDistanceKm) || 12.0;

    const created = await addCorporateAccount(
      newCompanyName.trim(),
      cleanDomain,
      [cleanLoc],
      dist,
      'percentage',
      0
    );

    const newComp: ExtendedCompany = {
      ...created,
      isActive: true,
      billingEmail: newBillingEmail.trim() || `accounts@${cleanDomain}`,
      mealSubsidyAmount: 0,
      deliveryFeeMode: 'distance',
      flatFeeAmount: 0,
    };
    setCompanies((prev) => [...prev, newComp]);
    setIsAddCompanyModalOpen(false);
    setNewCompanyName('');
    setNewBillingEmail('');
    setNewLocationAddress('');
    Alert.alert('Company Added', `${newComp.companyName} has been enrolled.`);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Banner with + Add Company button */}
      <View style={styles.topHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
            Corporate Directory
          </Text>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
            {companies.length} corporate partner locations & meal subsidies
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setIsAddCompanyModalOpen(true)}
          style={[styles.addBtn, { backgroundColor: theme.brandGold }]}
        >
          <Ionicons name="add" size={16} color={theme.onBrandGold} />
          <Text style={[styles.addBtnText, { color: theme.onBrandGold }]}>Add Company</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={companies}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        renderItem={({ item: company }) => {
          const isActive = company.isActive !== false;
          const deliverySummary =
            company.deliveryFeeMode === 'free'
              ? 'Free Delivery'
              : company.deliveryFeeMode === 'flat'
              ? `Flat Fee (R${(company.flatFeeAmount || 20).toFixed(2)})`
              : `Distance Tier (${company.distanceKm.toFixed(1)} km = R100)`;

          return (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              {/* Header */}
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.companyName, { color: theme.textPrimary }]}>
                    {company.companyName}
                  </Text>
                  <Text style={[styles.billingEmail, { color: theme.textSecondary }]}>
                    📧 Billing: {company.billingEmail || `accounts@${company.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.za`}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusChip,
                    { backgroundColor: isActive ? 'rgba(67, 160, 71, 0.15)' : 'rgba(239, 68, 68, 0.15)' },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      { color: isActive ? '#43A047' : '#EF4444' },
                    ]}
                  >
                    {isActive ? 'Active' : 'Suspended'}
                  </Text>
                </View>
              </View>

              {/* Financials & Delivery Information Banner */}
              <View style={[styles.benefitBanner, { backgroundColor: theme.chipBg }]}>
                <View style={styles.benefitCol}>
                  <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Company Subsidy:</Text>
                  <Text style={[styles.benefitValue, { color: theme.primary }]}>
                    R {(company.mealSubsidyAmount || 0).toFixed(2)} / meal
                  </Text>
                </View>
                <View style={styles.benefitCol}>
                  <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Corporate Discount:</Text>
                  <Text style={[styles.benefitValue, { color: theme.brandGold }]}>
                    {company.discountValue ? `${company.discountValue}% Off` : 'None'}
                  </Text>
                </View>
                <View style={styles.benefitCol}>
                  <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Delivery Fee:</Text>
                  <Text style={[styles.benefitValue, { color: theme.textPrimary }]}>
                    {deliverySummary}
                  </Text>
                </View>
              </View>

              {/* Locations */}
              <View style={styles.detailsRow}>
                <Text style={[styles.detailText, { color: theme.textMuted }]}>
                  📍 {company.locations[0]} ({company.distanceKm.toFixed(1)} km)
                </Text>
              </View>

              {/* Action Buttons Row */}
              <View style={styles.cardActions}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => handleOpenFinancials(company)}
                  style={[styles.actionBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}
                >
                  <Ionicons name="cash-outline" size={13} color={theme.primary} />
                  <Text style={[styles.actionBtnText, { color: theme.primary }]}>Financials</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => handleOpenDeliveryFee(company)}
                  style={[styles.actionBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}
                >
                  <Ionicons name="bicycle-outline" size={13} color={theme.brandGold} />
                  <Text style={[styles.actionBtnText, { color: theme.brandGold }]}>Delivery Fee</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => handleToggleSuspend(company)}
                  style={[
                    styles.actionBtn,
                    { borderColor: isActive ? theme.error : '#43A047', backgroundColor: theme.surfaceElevated },
                  ]}
                >
                  <Ionicons
                    name={isActive ? 'pause-circle-outline' : 'play-circle-outline'}
                    size={13}
                    color={isActive ? theme.error : '#43A047'}
                  />
                  <Text style={[styles.actionBtnText, { color: isActive ? theme.error : '#43A047' }]}>
                    {isActive ? 'Suspend' : 'Activate'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      {/* --- Edit Financials Modal --- */}
      <Modal visible={isFinancialsModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Corporate Financials & Benefits
            </Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              {editingCompany?.companyName}
            </Text>

            {/* Per Meal Subsidy Input */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                Per-Meal Subsidy (Rand covered by company):
              </Text>
              <TextInput
                value={subsidyInput}
                onChangeText={setSubsidyInput}
                keyboardType="decimal-pad"
                placeholder="25.00"
                placeholderTextColor={theme.textMuted}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>

            {/* Discount Type Picker */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                Order Discount Model:
              </Text>
              <View style={styles.discountToggleRow}>
                {(['percentage', 'fixed_zar', 'none'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    onPress={() => setDiscountTypeInput(t)}
                    style={[
                      styles.toggleChoice,
                      discountTypeInput === t && { backgroundColor: theme.primary },
                    ]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: discountTypeInput === t ? theme.textInverse : theme.textSecondary }}>
                      {t === 'percentage' ? '% Off' : t === 'fixed_zar' ? 'Fixed R' : 'None'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Discount Value Input */}
            {discountTypeInput !== 'none' && (
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                  {discountTypeInput === 'percentage' ? 'Discount Percentage (e.g. 10%):' : 'Fixed Rand Discount (e.g. R20):'}
                </Text>
                <TextInput
                  value={discountValInput}
                  onChangeText={setDiscountValInput}
                  keyboardType="decimal-pad"
                  placeholder="10"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
                />
              </View>
            )}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsFinancialsModalOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveFinancials}
                style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: theme.textInverse, fontWeight: '800' }}>Save & Broadcast Alert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Delivery Fee Tier Modal --- */}
      <Modal visible={isDeliveryFeeModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Delivery Fee Model
            </Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              {editingCompany?.companyName}
            </Text>

            <View style={{ width: '100%', gap: 10, marginVertical: 8 }}>
              {/* Option 1: Free Delivery */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleSelectDeliveryFeeMode('free')}
                style={[styles.feeOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.feeOptionIcon}>🎁</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>1. Free Delivery</Text>
                  <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                    Zero delivery charge for this company&apos;s employees
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 2: Flat Fee */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleSelectDeliveryFeeMode('flat')}
                style={[styles.feeOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.feeOptionIcon}>🏷️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>2. Flat Fee (R20.00)</Text>
                  <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                    Fixed standardized rate per checkout regardless of distance
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 3: Distance Tiers */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleSelectDeliveryFeeMode('distance')}
                style={[styles.feeOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.feeOptionIcon}>📏</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>3. Distance Tiers (Default)</Text>
                  <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                    Tiered pricing: 0-15km (R100), 15-20km (R140), 20-30km (R200)
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => setIsDeliveryFeeModalOpen(false)}
              style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder, width: '100%', marginTop: 6 }]}
            >
              <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- Add Company Modal --- */}
      <Modal visible={isAddCompanyModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Enroll New Corporate Partner
            </Text>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Company Name:</Text>
              <TextInput
                value={newCompanyName}
                onChangeText={setNewCompanyName}
                placeholder="e.g. Discovery Health Sandton"
                placeholderTextColor={theme.textMuted}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Billing Contact Email:</Text>
              <TextInput
                value={newBillingEmail}
                onChangeText={setNewBillingEmail}
                placeholder="invoices@company.co.za"
                keyboardType="email-address"
                placeholderTextColor={theme.textMuted}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Delivery Office Location / Address:</Text>
              <TextInput
                value={newLocationAddress}
                onChangeText={setNewLocationAddress}
                placeholder="1 Park Lane, Floor 2 Reception"
                placeholderTextColor={theme.textMuted}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity onPress={() => setIsAddCompanyModalOpen(false)} style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}>
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleAddCompany} style={[styles.modalSaveBtn, { backgroundColor: theme.brandGold }]}>
                <Text style={{ color: theme.onBrandGold, fontWeight: '800' }}>Enroll Company</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  headerSubtitle: {
    fontSize: 12,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 12,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  companyName: {
    fontSize: 15,
    fontWeight: '800',
  },
  billingEmail: {
    fontSize: 11,
    marginTop: 2,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  benefitBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
  },
  benefitCol: {
    flex: 1,
    gap: 2,
  },
  benefitLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  benefitValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  detailsRow: {
    gap: 2,
  },
  detailText: {
    fontSize: 11,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalSub: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: -8,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputField: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  discountToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toggleChoice: {
    flex: 1,
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(150, 150, 150, 0.1)',
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feeOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  feeOptionIcon: {
    fontSize: 20,
  },
  feeOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  feeOptionDesc: {
    fontSize: 11,
  },
});
