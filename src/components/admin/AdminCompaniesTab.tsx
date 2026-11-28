import React, { useState, useEffect, useRef } from 'react';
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
import { adminSaveCompanySitesInDb, SiteInput } from '../../services/supabaseDataService';
import { siteLabel, validateSitesForSave } from '../../utils/deliverySites';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ExtendedCompany extends CorporateAccount {
  isActive?: boolean;
  billingEmail?: string;
  mealSubsidyAmount?: number;
  deliveryFeeMode?: 'free' | 'flat' | 'distance';
  flatFeeAmount?: number;
}

export interface AdminCompaniesTabProps {
  /** A company to open and scroll to, e.g. when chosen on the Overview tab. */
  focusCompanyId?: string | null;
}

export const AdminCompaniesTab: React.FC<AdminCompaniesTabProps> = ({ focusCompanyId }) => {
  const { theme, isDark } = useTheme();
  const {
    corporateAccounts,
    addCorporateAccount,
    updateCorporateAccountDetails,
    ensureCorporateAccountsLoaded,
    refreshBroadcasts,
  } = useCart();

  // Track which company cards are expanded (compressed by default, like OrdersScreen)
  const [expandedCompanyIds, setExpandedCompanyIds] = useState<Set<string>>(new Set());

  const toggleCompanyExpand = (companyId: string) => {
    setExpandedCompanyIds((prev) => {
      const next = new Set(prev);
      if (next.has(companyId)) {
        next.delete(companyId);
      } else {
        next.add(companyId);
      }
      return next;
    });
  };

  const listRef = useRef<FlatList<ExtendedCompany>>(null);
  const [highlightedCompanyId, setHighlightedCompanyId] = useState<string | null>(null);

  // Local state initialized from corporateAccounts with fallback extensions
  const [companies, setCompanies] = useState<ExtendedCompany[]>(() =>
    corporateAccounts.map((c) => ({
      ...c,
      isActive: c.isActive !== false,
      billingEmail: c.billingEmail || '',
      mealSubsidyAmount: c.mealSubsidyAmount ?? 0.0,
      deliveryFeeMode: c.deliveryFeeMode || 'distance',
      flatFeeAmount: c.flatFeeAmount ?? 20.0,
    }))
  );

  // Opened from Overview: expand the company, scroll to it and highlight it briefly.
  const focusIndex = focusCompanyId ? companies.findIndex((c) => c.id === focusCompanyId) : -1;
  useEffect(() => {
    if (!focusCompanyId || focusIndex < 0) return;
    setExpandedCompanyIds((prev) => new Set(prev).add(focusCompanyId));
    setHighlightedCompanyId(focusCompanyId);
    const scroll = setTimeout(
      () => listRef.current?.scrollToIndex({ index: focusIndex, animated: true, viewPosition: 0 }),
      150
    );
    const clear = setTimeout(() => setHighlightedCompanyId(null), 2500);
    return () => {
      clearTimeout(scroll);
      clearTimeout(clear);
    };
  }, [focusCompanyId, focusIndex]);

  useEffect(() => {
    if (corporateAccounts.length > 0) {
      setCompanies((prev) =>
        corporateAccounts.map((c) => {
          const existing = prev.find((p) => p.id === c.id);
          return {
            ...c,
            isActive: c.isActive ?? existing?.isActive ?? true,
            billingEmail: c.billingEmail || '',
            mealSubsidyAmount: c.mealSubsidyAmount ?? existing?.mealSubsidyAmount ?? 0.0,
            deliveryFeeMode: c.deliveryFeeMode || existing?.deliveryFeeMode || 'distance',
            flatFeeAmount: c.flatFeeAmount ?? existing?.flatFeeAmount ?? 20.0,
          };
        })
      );
    }
  }, [corporateAccounts]);

  const saveOrRestore = async (save: () => Promise<void>): Promise<boolean> => {
    try {
      await save();
      return true;
    } catch (e: any) {
      await ensureCorporateAccountsLoaded(true);
      Alert.alert('Not Saved', e?.message || 'The change could not be saved. Please try again.');
      return false;
    }
  };

  // Financials Modal
  const [isFinancialsModalOpen, setIsFinancialsModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<ExtendedCompany | null>(null);
  const [billingEmailInput, setBillingEmailInput] = useState('');
  const [discountTypeInput, setDiscountTypeInput] = useState<'percentage' | 'fixed_zar' | 'none'>('percentage');
  const [discountValInput, setDiscountValInput] = useState('');
  const [subsidyInput, setSubsidyInput] = useState('');

  // Delivery Fee Modal (with customizable Flat Fee)
  const [isDeliveryFeeModalOpen, setIsDeliveryFeeModalOpen] = useState(false);
  const [selectedFeeMode, setSelectedFeeMode] = useState<'free' | 'flat' | 'distance'>('distance');
  const [flatFeeInput, setFlatFeeInput] = useState('20.00');

  // Add Company Modal (with multiple office locations)
  const [isAddCompanyModalOpen, setIsAddCompanyModalOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newBillingEmail, setNewBillingEmail] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [newLocations, setNewLocations] = useState<string[]>(['']);
  const [newDistanceKm, setNewDistanceKm] = useState('10.0');

  // Sites and floors editor for an existing company (migration v29)
  const [isLocationsModalOpen, setIsLocationsModalOpen] = useState(false);
  const [editingSites, setEditingSites] = useState<SiteInput[]>([]);
  const [isSavingSites, setIsSavingSites] = useState(false);
  const blankSite = (): SiteInput => ({ locationName: '', buildingName: '', streetAddress: '', floors: [] });
  const updateSite = (idx: number, patch: Partial<SiteInput>) =>
    setEditingSites((prev) => prev.map((site, i) => (i === idx ? { ...site, ...patch } : site)));

  // Open Financials Modal
  const handleOpenFinancials = (company: ExtendedCompany) => {
    setEditingCompany(company);
    setBillingEmailInput(company.billingEmail || '');
    setDiscountTypeInput(!company.discountValue ? 'none' : company.discountType === 'fixed_zar' ? 'fixed_zar' : 'percentage');
    setDiscountValInput(String(company.discountValue ?? 0));
    setSubsidyInput(company.mealSubsidyAmount ? company.mealSubsidyAmount.toFixed(2) : '');
    setIsFinancialsModalOpen(true);
  };

  // Saves the discount and billing email; tells the company's staff only if the discount changed.
  const handleSaveFinancials = async () => {
    if (!editingCompany) return;
    const discountVal = discountTypeInput === 'none' ? 0 : parseFloat(discountValInput);
    if (discountTypeInput !== 'none') {
      const max = discountTypeInput === 'percentage' ? 100 : 1000;
      if (!Number.isFinite(discountVal) || discountVal <= 0 || discountVal > max) {
        Alert.alert(
          'Check the Discount',
          discountTypeInput === 'percentage'
            ? 'Enter a percentage above 0 and up to 100, or choose None.'
            : 'Enter a Rand amount above 0, or choose None.'
        );
        return;
      }
    }
    const subsidyText = subsidyInput.trim().replace(/^Rs*/i, '');
    const subsidy = subsidyText === '' ? 0 : Number(subsidyText);
    if (!Number.isFinite(subsidy) || subsidy < 0 || subsidy > 1000 || !/^d+(.d{1,2})?$/.test(subsidyText || '0')) {
      Alert.alert('Check the Meal Subsidy', 'Enter a Rand amount from 0 to 1000 (for example 25 or 25.50), or leave it empty for none.');
      return;
    }
    const billing = billingEmailInput.trim();
    if (billing && !EMAIL_PATTERN.test(billing)) {
      Alert.alert('Check the Billing Email', 'Enter a valid email address, or leave it empty.');
      return;
    }

    const effectiveType = discountTypeInput === 'fixed_zar' ? 'fixed_zar' : 'percentage';
    const discountChanged =
      discountVal !== (editingCompany.discountValue || 0) ||
      (discountVal > 0 && effectiveType !== (editingCompany.discountType || 'percentage')) ||
      subsidy !== (editingCompany.mealSubsidyAmount || 0);

    setIsFinancialsModalOpen(false);
    const financialsSaved = await saveOrRestore(() =>
      updateCorporateAccountDetails(editingCompany.id, {
        discountType: effectiveType,
        discountValue: discountVal,
        mealSubsidyAmount: subsidy,
        billingEmail: billing,
      })
    );
    if (!financialsSaved) return;
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === editingCompany.id
          ? { ...c, discountType: effectiveType, discountValue: discountVal, mealSubsidyAmount: subsidy, billingEmail: billing }
          : c
      )
    );

    const discountParts = [
      discountVal === 0
        ? ''
        : effectiveType === 'percentage'
        ? `${discountVal}% off the meals in each order`
        : `R${discountVal.toFixed(2)} off the meals in each order`,
      subsidy > 0 ? `a meal subsidy of R${subsidy.toFixed(2)} towards the meals in each order` : '',
    ].filter(Boolean);
    const discountSummary = discountParts.length ? discountParts.join(' and ') : 'no company discount or meal subsidy';

    // The database tells the company's staff (in-app and push) whenever the discount or
    // meal subsidy changes (migration v24), so it is never missed or sent twice.
    if (discountChanged) await refreshBroadcasts();

    Alert.alert(
      'Saved',
      `${editingCompany.companyName}: ${discountSummary}. Billing email: ${billing || 'not set'}.` +
        (discountChanged ? "\n\nThe company's staff were sent an in-app message about the new discount." : '')
    );
  };

  // Open Delivery Fee Modal
  const handleOpenDeliveryFee = (company: ExtendedCompany) => {
    setEditingCompany(company);
    setSelectedFeeMode(company.deliveryFeeMode || 'distance');
    setFlatFeeInput(
      company.flatFeeAmount && company.flatFeeAmount > 0
        ? company.flatFeeAmount.toFixed(2)
        : '20.00'
    );
    setIsDeliveryFeeModalOpen(true);
  };

  const handleSaveDeliveryFeeMode = async (overrideMode?: 'free' | 'flat' | 'distance') => {
    if (!editingCompany) return;
    const mode = overrideMode || selectedFeeMode;
    const parsedFlat = parseFloat(flatFeeInput);
    const flat = mode === 'flat' ? (isNaN(parsedFlat) || parsedFlat < 0 ? 20.0 : parsedFlat) : 0;

    setCompanies((prev) =>
      prev.map((c) =>
        c.id === editingCompany.id ? { ...c, deliveryFeeMode: mode, flatFeeAmount: flat } : c
      )
    );
    setIsDeliveryFeeModalOpen(false);

    const feeSaved = await saveOrRestore(() =>
      updateCorporateAccountDetails(editingCompany.id, {
        deliveryFeeMode: mode,
        flatFeeAmount: flat,
        distanceKm: mode === 'free' ? 0 : editingCompany.distanceKm || 10,
      })
    );
    if (!feeSaved) return;

    const summary =
      mode === 'free'
        ? 'Free Delivery'
        : mode === 'flat'
        ? `Custom Flat Fee of R${flat.toFixed(2)}`
        : `Distance Tiers (${editingCompany.distanceKm.toFixed(1)} km)`;

    Alert.alert('Delivery Fee Updated', `${editingCompany.companyName} delivery setting updated to: ${summary}.`);
  };

  // Open the sites and floors editor for an existing company
  const handleOpenManageLocations = (company: ExtendedCompany) => {
    setEditingCompany(company);
    const sites = company.sites || [];
    setEditingSites(
      sites.length > 0
        ? sites.map((site) => ({
            id: site.id,
            locationName: site.locationName,
            buildingName: site.buildingName,
            streetAddress: site.streetAddress,
            city: site.city,
            floors: [...site.floors],
          }))
        : [blankSite()]
    );
    setIsLocationsModalOpen(true);
  };

  // Saves the whole set in one step. The database checks the admin, moves customers off a
  // removed site or floor, and updates the address on open orders at each site.
  const handleSaveLocations = async () => {
    if (!editingCompany || isSavingSites) return;
    const checked = validateSitesForSave(editingSites);
    if ('error' in checked) {
      Alert.alert('Check the Sites', checked.error);
      return;
    }
    setIsSavingSites(true);
    const result = await adminSaveCompanySitesInDb(editingCompany.id, checked.sites);
    setIsSavingSites(false);
    if (!result.ok) {
      Alert.alert('Not Saved', result.error || 'The sites could not be saved. Please try again.');
      return;
    }
    setIsLocationsModalOpen(false);
    await ensureCorporateAccountsLoaded(true);
    const floors = checked.sites.reduce((n, site) => n + site.floors.length, 0);
    Alert.alert(
      'Sites Saved',
      `${editingCompany.companyName}: ${checked.sites.length} site(s), ${floors} floor(s).` +
        (result.customersMoved
          ? `\n\n${result.customersMoved} customer(s) on a removed site were moved to ${checked.sites[0].locationName}.`
          : '')
    );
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
            await saveOrRestore(() => updateCorporateAccountDetails(company.id, { isActive: !isCurrentlyActive }));
          },
        },
      ]
    );
  };

  // Add Company with Multiple Locations
  const handleAddCompany = async () => {
    if (!newCompanyName.trim()) {
      Alert.alert('Error', 'Please enter a valid company name.');
      return;
    }
    // Optional and for reference only: registration is open to any email (client decision).
    // Never guessed from the name, so the record holds only what an admin typed.
    const cleanDomain = newDomain.trim().toLowerCase().replace(/^@/, '');
    if (cleanDomain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(cleanDomain)) {
      Alert.alert('Check the Email Domain', 'Enter a domain such as discovery.co.za, or leave it empty.');
      return;
    }
    const finalLocations = newLocations.map((l) => l.trim()).filter(Boolean);
    if (finalLocations.length === 0) {
      Alert.alert('Location Required', 'Enter at least one delivery location.');
      return;
    }
    const dist = parseFloat(newDistanceKm);
    if (!Number.isFinite(dist) || dist < 0) {
      Alert.alert('Check the Distance', 'Enter the distance from the kitchen in km.');
      return;
    }
    const billing = newBillingEmail.trim();
    if (billing && !EMAIL_PATTERN.test(billing)) {
      Alert.alert('Check the Billing Email', 'Enter a valid email address, or leave it empty.');
      return;
    }

    let created;
    try {
      created = await addCorporateAccount(
        newCompanyName.trim(),
        cleanDomain,
        finalLocations,
        dist,
        'percentage',
        0,
        billing,
        'distance',
        20
      );
    } catch (e: any) {
      Alert.alert('Not Saved', e?.message || 'The company could not be saved.');
      return;
    }

    const newComp: ExtendedCompany = {
      ...created,
      locations: finalLocations,
      isActive: true,
      billingEmail: billing,
      mealSubsidyAmount: 0,
      deliveryFeeMode: 'distance',
      flatFeeAmount: 20,
    };
    setCompanies((prev) => [...prev, newComp]);
    setIsAddCompanyModalOpen(false);
    setNewCompanyName('');
    setNewBillingEmail('');
    setNewDomain('');
    setNewLocations(['']);
    setNewDistanceKm('10.0');
    Alert.alert(
      'Company Enrolled ✓',
      `${newComp.companyName} has been enrolled with ${finalLocations.length} delivery location(s).`
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Top Banner with + Add Company button */}
      <View style={styles.topHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
            Corporate Directory
          </Text>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
            {companies.length} corporate partners • Tap any card to expand details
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
        ref={listRef}
        data={companies}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: true })
        }
        renderItem={({ item: company }) => {
          const isActive = company.isActive !== false;
          const isExpanded = expandedCompanyIds.has(company.id);

          const deliverySummary =
            company.deliveryFeeMode === 'free'
              ? 'Free Delivery'
              : company.deliveryFeeMode === 'flat'
              ? `Flat Fee (R${(company.flatFeeAmount || 20).toFixed(2)})`
              : `Distance Tier (${company.distanceKm.toFixed(1)} km)`;

          const discountBadgeSummary = company.discountValue
            ? company.discountType === 'fixed_zar'
              ? `R${company.discountValue} Off`
              : `${company.discountValue}% Off`
            : 'No discount';

          return (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.surface,
                  borderColor: highlightedCompanyId === company.id ? theme.brandGold : theme.surfaceBorder,
                },
              ]}
            >
              {/* Compressed Header (Clickable Accordion like OrdersScreen) */}
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => toggleCompanyExpand(company.id)}
                style={styles.compressedHeaderBtn}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.companyName, { color: theme.textPrimary }]} numberOfLines={1}>
                      {company.companyName}
                    </Text>
                    <Text style={[styles.compressedSummaryLine, { color: theme.textSecondary }]} numberOfLines={1}>
                      📍 {company.locations.length} {company.locations.length === 1 ? 'office' : 'offices'} •{' '}
                      {discountBadgeSummary} • {deliverySummary}
                    </Text>
                  </View>

                  <View style={styles.headerRightGroup}>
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
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={theme.textMuted}
                    />
                  </View>
                </View>

                <View style={styles.expandHintBar}>
                  <Text style={[styles.expandHintText, { color: theme.brandGold }]}>
                    {isExpanded ? 'Hide client details & controls' : 'Tap to view locations, billing & fee controls'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Expanded Details Section */}
              {isExpanded && (
                <View style={[styles.expandedContent, { borderTopColor: theme.surfaceBorder }]}>
                  <Text style={[styles.billingEmail, { color: theme.textSecondary }]}>
                    📧 Billing: {company.billingEmail || 'Not set (add it under Financials)'}
                  </Text>
                  <Text style={[styles.billingEmail, { color: theme.textSecondary }]}>
                    🌐 Email domains (reference only): {company.domains.length > 0 ? company.domains.map((d) => `@${d}`).join(', ') : 'None recorded'}
                  </Text>
                  <Text style={[styles.billingEmail, { color: theme.textSecondary }]}>
                    👥 {company.activeUsersCount} registered {company.activeUsersCount === 1 ? 'customer' : 'customers'}
                  </Text>

                  {/* Financials & Delivery Information Banner */}
                  <View style={[styles.benefitBanner, { backgroundColor: theme.chipBg }]}>
                    <View style={styles.benefitCol}>
                      <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Corporate Discount:</Text>
                      <Text style={[styles.benefitValue, { color: theme.brandGold }]}>
                        {company.discountValue
                          ? company.discountType === 'fixed_zar'
                            ? `R${company.discountValue} Off`
                            : `${company.discountValue}% Off`
                          : 'None'}
                      </Text>
                    </View>
                    <View style={styles.benefitCol}>
                      <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Meal Subsidy:</Text>
                      <Text style={[styles.benefitValue, { color: theme.brandGold }]}>
                        {company.mealSubsidyAmount ? `R${company.mealSubsidyAmount.toFixed(2)} / order` : 'None'}
                      </Text>
                    </View>
                    <View style={styles.benefitCol}>
                      <Text style={[styles.benefitLabel, { color: theme.textSecondary }]}>Delivery Fee:</Text>
                      <Text style={[styles.benefitValue, { color: theme.textPrimary }]}>
                        {deliverySummary}
                      </Text>
                    </View>
                  </View>

                  {/* Delivery sites with their addresses and floors */}
                  <View style={styles.locationsSection}>
                    <View style={styles.locationsSectionHeader}>
                      <Text style={[styles.locationsHeading, { color: theme.textPrimary }]}>
                        Delivery Sites ({(company.sites || []).length || company.locations.length})
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleOpenManageLocations(company)}
                        style={[styles.manageLocInlineBtn, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}
                      >
                        <Ionicons name="create-outline" size={13} color={theme.brandGold} />
                        <Text style={[styles.manageLocInlineText, { color: theme.brandGold }]}>
                          Edit Sites & Floors
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {(company.sites || []).length > 0
                      ? (company.sites || []).map((site) => (
                          <View key={`${company.id}-site-${site.id}`} style={styles.locationBulletRow}>
                            <Ionicons name="location-outline" size={13} color={theme.brandGold} />
                            <Text style={[styles.detailText, { color: theme.textSecondary, flex: 1 }]}>
                              <Text style={{ fontWeight: '700', color: theme.textPrimary }}>{siteLabel(site)}</Text>
                              {`\n${site.streetAddress}\n`}
                              {site.floors.length > 0 ? `Floors: ${site.floors.join(', ')}` : 'No floor choice'}
                            </Text>
                          </View>
                        ))
                      : company.locations.map((loc, idx) => (
                          <View key={`${company.id}-loc-${idx}`} style={styles.locationBulletRow}>
                            <Ionicons name="location-outline" size={13} color={theme.brandGold} />
                            <Text style={[styles.detailText, { color: theme.textSecondary }]}>{loc}</Text>
                          </View>
                        ))}
                  </View>

                  {/* Action Buttons Row */}
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleOpenFinancials(company)}
                      style={[styles.actionBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}
                    >
                      <Ionicons name="cash-outline" size={13} color={theme.primary} />
                      <Text style={[styles.actionBtnText, { color: theme.primary }]} numberOfLines={1}>
                        Financials
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleOpenDeliveryFee(company)}
                      style={[styles.actionBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}
                    >
                      <Ionicons name="bicycle-outline" size={13} color={theme.brandGold} />
                      <Text style={[styles.actionBtnText, { color: theme.brandGold }]} numberOfLines={1}>
                        Delivery Fee
                      </Text>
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
                      <Text style={[styles.actionBtnText, { color: isActive ? theme.error : '#43A047' }]} numberOfLines={1}>
                        {isActive ? 'Suspend' : 'Activate'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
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
              { backgroundColor:theme.overlay},
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Corporate Financials &amp; Benefits
            </Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              {editingCompany?.companyName}
            </Text>

            <Text style={[styles.modalSub, { color: theme.textMuted }]}>
              The discount and the meal subsidy both come off the meals in each day's order (never the delivery fee), followed by any personal discount set under Users. Orders already paid keep their price.
            </Text>

            {/* Billing contact */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                Company Billing Email:
              </Text>
              <TextInput
                value={billingEmailInput}
                onChangeText={setBillingEmailInput}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="accounts@company.co.za"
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

            {/* Meal subsidy: Rands the company pays towards each day's meals, on top of the discount */}
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                Meal Subsidy per Order (R, optional):
              </Text>
              <TextInput
                testID="meal-subsidy-input"
                value={subsidyInput}
                onChangeText={setSubsidyInput}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={theme.textMuted}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>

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
                <Text style={{ color: theme.textInverse, fontWeight: '800', fontSize: 12 }}>
                  Save
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Delivery Fee Tier Modal (With Customizable Flat Fee) --- */}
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
              { backgroundColor:theme.overlay},
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Delivery Fee Model
            </Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              {editingCompany?.companyName}
            </Text>

            <View style={{ width: '100%', gap: 10, marginVertical: 4 }}>
              {/* Option 1: Free Delivery */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSelectedFeeMode('free')}
                style={[
                  styles.feeOptionRow,
                  {
                    backgroundColor: selectedFeeMode === 'free' ? theme.primaryMuted : theme.surface,
                    borderColor: selectedFeeMode === 'free' ? theme.primary : theme.surfaceBorder,
                  },
                ]}
              >
                <Text style={styles.feeOptionIcon}>🎁</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>1. Free Delivery</Text>
                  <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                    Zero delivery charge for this company&apos;s employees
                  </Text>
                </View>
                {selectedFeeMode === 'free' && (
                  <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
                )}
              </TouchableOpacity>

              {/* Option 2: Customizable Flat Fee */}
              <View
                style={[
                  styles.feeOptionContainer,
                  {
                    backgroundColor: selectedFeeMode === 'flat' ? theme.primaryMuted : theme.surface,
                    borderColor: selectedFeeMode === 'flat' ? theme.primary : theme.surfaceBorder,
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setSelectedFeeMode('flat')}
                  style={styles.feeOptionHeaderRow}
                >
                  <Text style={styles.feeOptionIcon}>🏷️</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>
                      2. Custom Flat Fee (R{parseFloat(flatFeeInput || '0').toFixed(2)})
                    </Text>
                    <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                      Custom fixed rate per checkout regardless of distance
                    </Text>
                  </View>
                  {selectedFeeMode === 'flat' && (
                    <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
                  )}
                </TouchableOpacity>

                {/* Custom Flat Fee Rand Input */}
                <View style={[styles.customFlatInputWrap, { borderTopColor: theme.surfaceBorder }]}>
                  <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                    Set Flat Delivery Fee Amount (Rand):
                  </Text>
                  <View style={styles.customFlatInputRow}>
                    <View style={[styles.randPrefixBox, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                      <Text style={{ color: theme.textPrimary, fontWeight: '800', fontSize: 13 }}>R</Text>
                    </View>
                    <TextInput
                      value={flatFeeInput}
                      onChangeText={(txt) => {
                        setSelectedFeeMode('flat');
                        setFlatFeeInput(txt);
                      }}
                      onFocus={() => setSelectedFeeMode('flat')}
                      keyboardType="decimal-pad"
                      placeholder="20.00"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.inputField,
                        {
                          flex: 1,
                          backgroundColor: theme.surfaceElevated,
                          color: theme.textPrimary,
                          borderColor: theme.surfaceBorder,
                        },
                      ]}
                    />
                  </View>
                </View>
              </View>

              {/* Option 3: Distance Tiers */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setSelectedFeeMode('distance')}
                style={[
                  styles.feeOptionRow,
                  {
                    backgroundColor: selectedFeeMode === 'distance' ? theme.primaryMuted : theme.surface,
                    borderColor: selectedFeeMode === 'distance' ? theme.primary : theme.surfaceBorder,
                  },
                ]}
              >
                <Text style={styles.feeOptionIcon}>📏</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeOptionTitle, { color: theme.textPrimary }]}>3. Distance Tiers (Default)</Text>
                  <Text style={[styles.feeOptionDesc, { color: theme.textSecondary }]}>
                    Tiered pricing: up to 15 km R100, up to 20 km R140, up to 30 km R200, over 30 km R350
                  </Text>
                </View>
                {selectedFeeMode === 'distance' && (
                  <Ionicons name="checkmark-circle" size={18} color={theme.primary} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsDeliveryFeeModalOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleSaveDeliveryFeeMode()}
                style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: theme.textInverse, fontWeight: '800', fontSize: 12 }}>
                  Save Delivery Fee
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Sites and Floors Modal (Existing Company) --- */}
      <Modal visible={isLocationsModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Delivery Sites & Floors</Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              {editingCompany?.companyName}. Customers choose from these; only admins can change them. Leave a site
              without floors when there is no floor to choose. The first floor is the default.
            </Text>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 14 }}>
              {editingSites.map((site, idx) => (
                <View key={site.id || `new-site-${idx}`} style={[styles.siteEditorCard, { borderColor: theme.surfaceBorder }]}>
                  <View style={styles.siteEditorHeader}>
                    <Text style={[styles.locationsHeading, { color: theme.textPrimary }]}>
                      Site {idx + 1}{idx === 0 ? ' (default for new customers)' : ''}
                    </Text>
                    {editingSites.length > 1 && (
                      <TouchableOpacity
                        accessibilityLabel={`Remove site ${idx + 1}`}
                        onPress={() => setEditingSites((prev) => prev.filter((_, i) => i !== idx))}
                        style={[styles.removeLocBtn, { borderColor: theme.surfaceBorder }]}
                      >
                        <Ionicons name="trash-outline" size={16} color={theme.error} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <TextInput
                    value={site.locationName}
                    onChangeText={(txt) => updateSite(idx, { locationName: txt })}
                    placeholder="Site name customers see (e.g. Betway JHB)"
                    placeholderTextColor={theme.textMuted}
                    maxLength={80}
                    style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
                  />
                  <TextInput
                    value={site.buildingName}
                    onChangeText={(txt) => updateSite(idx, { buildingName: txt })}
                    placeholder="Building (e.g. Melrose Arch)"
                    placeholderTextColor={theme.textMuted}
                    maxLength={120}
                    style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
                  />
                  <TextInput
                    value={site.streetAddress}
                    onChangeText={(txt) => updateSite(idx, { streetAddress: txt })}
                    placeholder="Full street address, as printed on delivery notes"
                    placeholderTextColor={theme.textMuted}
                    maxLength={240}
                    multiline
                    style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
                  />
                  {site.floors.map((floor, fIdx) => (
                    <View key={`floor-${idx}-${fIdx}`} style={styles.multiLocationInputRow}>
                      <TextInput
                        value={floor}
                        onChangeText={(txt) => updateSite(idx, { floors: site.floors.map((f, i) => (i === fIdx ? txt : f)) })}
                        placeholder={`Floor ${fIdx + 1} (e.g. 1st Floor Delivery)`}
                        placeholderTextColor={theme.textMuted}
                        maxLength={80}
                        style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }, { flex: 1 }]}
                      />
                      <TouchableOpacity
                        accessibilityLabel={`Remove floor ${fIdx + 1}`}
                        onPress={() => updateSite(idx, { floors: site.floors.filter((_, i) => i !== fIdx) })}
                        style={[styles.removeLocBtn, { borderColor: theme.surfaceBorder }]}
                      >
                        <Ionicons name="close" size={16} color={theme.error} />
                      </TouchableOpacity>
                    </View>
                  ))}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => updateSite(idx, { floors: [...site.floors, ''] })}
                    style={styles.addFloorBtn}
                  >
                    <Ionicons name="add" size={14} color={theme.brandGold} />
                    <Text style={[styles.addAnotherLocText, { color: theme.brandGold }]}>Add floor</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setEditingSites((prev) => [...prev, blankSite()])}
              style={[styles.addAnotherLocBtn, { borderColor: theme.brandGold }]}
            >
              <Ionicons name="add-circle-outline" size={16} color={theme.brandGold} />
              <Text style={[styles.addAnotherLocText, { color: theme.brandGold }]}>Add Another Site</Text>
            </TouchableOpacity>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsLocationsModalOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveLocations}
                disabled={isSavingSites}
                style={[styles.modalSaveBtn, { backgroundColor: theme.primary, opacity: isSavingSites ? 0.6 : 1 }]}
              >
                <Text style={{ color: theme.textInverse, fontWeight: '800', fontSize: 12 }}>
                  {isSavingSites ? 'Saving…' : 'Save Sites'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Add Company Modal (With Multiple Delivery Office Locations) --- */}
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
              { backgroundColor:theme.overlay},
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Enroll New Corporate Partner
            </Text>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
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
                <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Company Email Domain (optional, reference only):</Text>
                <TextInput
                  value={newDomain}
                  onChangeText={setNewDomain}
                  placeholder="e.g. discovery.co.za"
                  autoCapitalize="none"
                  keyboardType="email-address"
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
                <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Distance from YKC Kitchen (km):</Text>
                <TextInput
                  value={newDistanceKm}
                  onChangeText={setNewDistanceKm}
                  placeholder="10.0"
                  keyboardType="decimal-pad"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
                />
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.locationsSectionHeader}>
                  <Text style={[styles.inputLabel, { color: theme.brandGold }]}>
                    Delivery Office Locations ({newLocations.length}):
                  </Text>
                </View>

                <View style={{ gap: 8 }}>
                  {newLocations.map((loc, idx) => (
                    <View key={`new-loc-${idx}`} style={styles.multiLocationInputRow}>
                      <TextInput
                        value={loc}
                        onChangeText={(txt) => {
                          const updated = [...newLocations];
                          updated[idx] = txt;
                          setNewLocations(updated);
                        }}
                        placeholder={`Location #${idx + 1} (e.g. 1 Park Lane, Floor 2)`}
                        placeholderTextColor={theme.textMuted}
                        style={[
                          styles.inputField,
                          {
                            flex: 1,
                            backgroundColor: theme.surface,
                            color: theme.textPrimary,
                            borderColor: theme.surfaceBorder,
                          },
                        ]}
                      />
                      {newLocations.length > 1 && (
                        <TouchableOpacity
                          onPress={() => setNewLocations((prev) => prev.filter((_, i) => i !== idx))}
                          style={[styles.removeLocBtn, { borderColor: theme.surfaceBorder }]}
                        >
                          <Ionicons name="close-circle-outline" size={18} color={theme.error} />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </View>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setNewLocations((prev) => [...prev, ''])}
                  style={[styles.addAnotherLocBtn, { borderColor: theme.brandGold, marginTop: 6 }]}
                >
                  <Ionicons name="add-circle-outline" size={15} color={theme.brandGold} />
                  <Text style={[styles.addAnotherLocText, { color: theme.brandGold }]}>
                    + Add Another Office Location
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsAddCompanyModalOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleAddCompany}
                style={[styles.modalSaveBtn, { backgroundColor: theme.brandGold }]}
              >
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
    gap: 10,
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
    flexShrink: 0,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 10,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  compressedHeaderBtn: {
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  companyName: {
    fontSize: 15,
    fontWeight: '800',
  },
  compressedSummaryLine: {
    fontSize: 12,
    marginTop: 2,
  },
  expandHintBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expandHintText: {
    fontSize: 11,
    fontWeight: '700',
  },
  expandedContent: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 2,
    gap: 10,
  },
  billingEmail: {
    fontSize: 11,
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
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    gap: 8,
  },
  benefitCol: {
    flex: 1,
    minWidth: 90,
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
  locationsSection: {
    gap: 6,
  },
  locationsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationsHeading: {
    fontSize: 12,
    fontWeight: '700',
  },
  manageLocInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  manageLocInlineText: {
    fontSize: 11,
    fontWeight: '700',
  },
  siteEditorCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  siteEditorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addFloorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  locationBulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontSize: 12,
    flex: 1,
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
    gap: 4,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 6,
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
    maxWidth: 420,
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
  feeOptionContainer: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  feeOptionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  customFlatInputWrap: {
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 6,
  },
  customFlatInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  randPrefixBox: {
    width: 36,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  multiLocationInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  removeLocBtn: {
    width: 38,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addAnotherLocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addAnotherLocText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
