import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { CorporateAccount } from '../../types';

export const CorporateWhitelistTab: React.FC = () => {
  const { theme } = useTheme();
  const { corporateAccounts, addCorporateAccount, addDomainToAccount } = useCart();

  // Modal states
  const [isAddAccountOpen, setIsAddAccountOpen] = useState<boolean>(false);
  const [isAddDomainOpen, setIsAddDomainOpen] = useState<boolean>(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  // Form states
  const [companyName, setCompanyName] = useState<string>('');
  const [primaryDomain, setPrimaryDomain] = useState<string>('');
  const [deliveryLocation, setDeliveryLocation] = useState<string>('');
  const [newDomainSuffix, setNewDomainSuffix] = useState<string>('');

  const handleCreateAccount = async () => {
    if (!companyName.trim() || !primaryDomain.trim()) {
      Alert.alert('Missing Fields', 'Please enter company name and domain suffix.');
      return;
    }

    const cleanDomain = primaryDomain.replace(/^@/, '').trim().toLowerCase();
    const loc = deliveryLocation.trim() || 'Sandhurst Building 1, Floor 3';

    await addCorporateAccount(companyName.trim(), cleanDomain, [loc]);

    setCompanyName('');
    setPrimaryDomain('');
    setDeliveryLocation('');
    setIsAddAccountOpen(false);

    Alert.alert(
      'Corporate Partner Registered',
      `${companyName} is now registered. All employees with @${cleanDomain} can register.`
    );
  };

  const handleAddDomain = async () => {
    if (!newDomainSuffix.trim() || !selectedAccountId) {
      Alert.alert('Missing Field', 'Please enter the domain extension.');
      return;
    }

    const cleanDomain = newDomainSuffix.replace(/^@/, '').trim().toLowerCase();
    await addDomainToAccount(selectedAccountId, cleanDomain);

    setNewDomainSuffix('');
    setIsAddDomainOpen(false);
    Alert.alert('Domain Whitelisted', `@${cleanDomain} is now whitelisted for this corporate account.`);
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      {/* Header & Add Button */}
      <View style={styles.sectionHeaderRow}>
        <View>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Corporate Partner Accounts ({corporateAccounts.length})
          </Text>
          <Text style={[styles.sectionSub, { color: theme.textSecondary }]}>
            Domain-gated corporate access & building drop-off points
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => setIsAddAccountOpen(true)}
          style={[styles.addAccountBtn, { backgroundColor: theme.primary }]}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.addAccountBtnText}>+ New Client</Text>
        </TouchableOpacity>
      </View>

      {/* Corporate Accounts List */}
      <View style={styles.accountsList}>
        {corporateAccounts.map((account) => (
          <View
            key={account.id}
            style={[styles.accountCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
          >
            {/* Top Row: Company Name & Active Users */}
            <View style={styles.accountTopRow}>
              <View style={styles.companyTitleCol}>
                <View style={styles.companyNameRow}>
                  <Ionicons name="business" size={18} color={theme.primary} />
                  <Text style={[styles.companyNameText, { color: theme.textPrimary }]}>
                    {account.companyName}
                  </Text>
                </View>
                <Text style={[styles.createdText, { color: theme.textMuted }]}>
                  Partner since {new Date(account.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                </Text>
              </View>

              <View style={[styles.usersBadge, { backgroundColor: theme.primaryMuted }]}>
                <Text style={[styles.usersBadgeText, { color: theme.primary }]}>
                  {account.activeUsersCount} Active Profiles
                </Text>
              </View>
            </View>

            {/* Allowed Domain Suffixes */}
            <View style={styles.domainSection}>
              <Text style={[styles.blockLabel, { color: theme.textSecondary }]}>APPROVED EMAIL DOMAINS:</Text>
              <View style={styles.domainsRow}>
                {account.domains.map((dom) => (
                  <View
                    key={dom}
                    style={[styles.domainPill, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorderLight }]}
                  >
                    <Ionicons name="shield-checkmark" size={12} color={theme.success} />
                    <Text style={[styles.domainText, { color: theme.textPrimary }]}>@{dom}</Text>
                  </View>
                ))}

                <TouchableOpacity
                  onPress={() => {
                    setSelectedAccountId(account.id);
                    setIsAddDomainOpen(true);
                  }}
                  style={[styles.addDomainBtn, { borderColor: theme.primary }]}
                >
                  <Ionicons name="add" size={12} color={theme.primary} />
                  <Text style={[styles.addDomainBtnText, { color: theme.primary }]}>+ Domain</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

            {/* Designated Delivery Locations */}
            <View style={styles.locationsSection}>
              <Text style={[styles.blockLabel, { color: theme.textSecondary }]}>DESIGNATED PANTRY DROP-OFF POINTS:</Text>
              {account.locations.map((loc, idx) => (
                <View key={idx} style={styles.locationItemRow}>
                  <Ionicons name="location-outline" size={14} color={theme.primary} />
                  <Text style={[styles.locationItemText, { color: theme.textSecondary }]}>{loc}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>

      {/* Add Account Modal */}
      <Modal visible={isAddAccountOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
            <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              + Register Corporate Partner
            </Text>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Company Legal Name</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                placeholder="e.g. Discovery Health Sandton"
                placeholderTextColor={theme.textMuted}
                value={companyName}
                onChangeText={setCompanyName}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Primary Whitelisted Domain</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                placeholder="e.g. discovery.co.za"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                value={primaryDomain}
                onChangeText={setPrimaryDomain}
              />

              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Primary Building Drop-off Floor</Text>
              <TextInput
                style={[styles.modalInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary }]}
                placeholder="e.g. 1 Discovery Place, Sandhurst, Level 3 Pantry"
                placeholderTextColor={theme.textMuted}
                value={deliveryLocation}
                onChangeText={setDeliveryLocation}
              />

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleCreateAccount}
                style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.modalSaveBtnText}>Register Corporate Partner</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsAddAccountOpen(false)}
                style={styles.cancelLink}
              >
                <Text style={[styles.cancelLinkText, { color: theme.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Domain Modal */}
      <Modal visible={isAddDomainOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight, maxHeight: '50%' }]}>
            <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />
            <Text style={[styles.modalTitle, { color: theme.textPrimary, marginBottom: 12 }]}>
              + Add Whitelisted Domain Extension
            </Text>

            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Domain Suffix</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary, marginBottom: 14 }]}
              placeholder="e.g. intellectdesign.com"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              value={newDomainSuffix}
              onChangeText={setNewDomainSuffix}
            />

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleAddDomain}
              style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.modalSaveBtnText}>Add to Whitelist</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setIsAddDomainOpen(false)}
              style={styles.cancelLink}
            >
              <Text style={[styles.cancelLinkText, { color: theme.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={styles.footerSpacing} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 11,
    marginTop: 2,
  },
  addAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addAccountBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  accountsList: {
    gap: 12,
  },
  accountCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  accountTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  companyTitleCol: {
    flex: 1,
    paddingRight: 8,
  },
  companyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  companyNameText: {
    fontSize: 15,
    fontWeight: '800',
  },
  createdText: {
    fontSize: 11,
    marginTop: 2,
  },
  usersBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  usersBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  domainSection: {
    gap: 6,
  },
  blockLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  domainsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  domainPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  domainText: {
    fontSize: 12,
    fontWeight: '600',
  },
  addDomainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addDomainBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  divider: {
    height: 1,
  },
  locationsSection: {
    gap: 4,
  },
  locationItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locationItemText: {
    fontSize: 12,
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '80%',
    borderTopWidth: 1,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
  },
  modalScroll: {
    paddingBottom: 20,
    gap: 8,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 13,
  },
  modalSaveBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  modalSaveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  cancelLink: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerSpacing: {
    height: 40,
  },
});
