import React, { useEffect, useState } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, ScrollView, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { CorporateAccount, DeliverySite } from '../types';
import { customerSite, isSiteDropoff, siteDefaultDropoff, siteLabel } from '../utils/deliverySites';

interface DeliveryPointPickerModalProps {
  visible: boolean;
  company?: CorporateAccount;
  currentLocationName?: string;
  currentFloor?: string;
  onSave: (locationName: string, floor: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

/**
 * Customers choose one of their company's sites and a floor at it. The sites, addresses and
 * floors are set by admins; nothing here can be typed in.
 */
export const DeliveryPointPickerModal: React.FC<DeliveryPointPickerModalProps> = ({
  visible,
  company,
  currentLocationName,
  currentFloor,
  onSave,
  onClose,
}) => {
  const { theme } = useTheme();
  const sites = company?.sites || [];
  const [siteId, setSiteId] = useState<string>('');
  const [floor, setFloor] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    const site = customerSite(company, currentLocationName);
    setSiteId(site?.id || '');
    setFloor(site && isSiteDropoff(site, currentFloor) ? currentFloor! : site ? siteDefaultDropoff(site) : '');
    setError('');
  }, [visible, company, currentLocationName, currentFloor]);

  if (!visible) return null;

  const site = sites.find((s) => s.id === siteId);

  const pickSite = (s: DeliverySite) => {
    setSiteId(s.id);
    setFloor(isSiteDropoff(s, floor) ? floor : siteDefaultDropoff(s));
  };

  const save = async () => {
    if (!site || saving) return;
    setSaving(true);
    setError('');
    const result = await onSave(site.locationName, floor || siteDefaultDropoff(site));
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error || 'Your delivery point could not be saved. Please try again.');
  };

  const option = (key: string, selected: boolean, icon: any, title: string, detail: string, onPress: () => void) => (
    <TouchableOpacity
      key={key}
      activeOpacity={0.8}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.option,
        { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
        selected && { borderColor: theme.primary, backgroundColor: theme.chipBg },
      ]}
    >
      <View style={styles.optionLeft}>
        <View style={[styles.iconCircle, { backgroundColor: selected ? theme.primary : theme.surfaceHighlight }]}>
          <Ionicons name={icon} size={18} color={selected ? theme.onPrimary : theme.textSecondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>{title}</Text>
          {!!detail && <Text style={[styles.optionDetail, { color: theme.textSecondary }]}>{detail}</Text>}
        </View>
      </View>
      <Ionicons
        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
        size={22}
        color={selected ? theme.primary : theme.textMuted}
      />
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
          <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>Delivery point</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {company?.companyName || 'Your company'}: sites and floors are set by Your Kitchen Co.
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: theme.surface }]}>
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            {sites.length === 0 && (
              <Text style={[styles.optionDetail, { color: theme.textSecondary }]}>
                Your company's delivery sites could not be loaded. Please try again shortly.
              </Text>
            )}

            {sites.length > 1 && (
              <>
                <Text style={[styles.section, { color: theme.textSecondary }]}>SITE</Text>
                {sites.map((s) =>
                  option(`site_${s.id}`, s.id === siteId, 'business', siteLabel(s), s.streetAddress, () => pickSite(s))
                )}
              </>
            )}

            {site && (
              <>
                <Text style={[styles.section, { color: theme.textSecondary }]}>
                  {site.floors.length > 0 ? 'FLOOR' : 'DROP-OFF'}
                </Text>
                {site.floors.length > 0 ? (
                  site.floors.map((f) =>
                    option(`floor_${f}`, f === floor, 'layers', f, sites.length > 1 ? '' : site.streetAddress, () => setFloor(f))
                  )
                ) : (
                  <View style={[styles.option, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                    <View style={styles.optionLeft}>
                      <View style={[styles.iconCircle, { backgroundColor: theme.surfaceHighlight }]}>
                        <Ionicons name="location" size={18} color={theme.textSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.optionTitle, { color: theme.textPrimary }]}>{siteLabel(site)}</Text>
                        <Text style={[styles.optionDetail, { color: theme.textSecondary }]}>
                          {site.streetAddress}. There is no floor to choose at this site.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </>
            )}

            {!!error && <Text style={[styles.error, { color: theme.error || '#C62828' }]}>{error}</Text>}
          </ScrollView>

          <TouchableOpacity
            onPress={save}
            disabled={!site || saving}
            style={[styles.saveBtn, { backgroundColor: theme.primary, opacity: !site || saving ? 0.6 : 1 }]}
          >
            {saving ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={[styles.saveText, { color: theme.onPrimary }]}>Save delivery point</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  container: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '85%',
    borderTopWidth: 1,
  },
  handleBar: { width: 44, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 12, fontWeight: '500', marginTop: 2 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: 12, gap: 10 },
  section: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginTop: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
  },
  optionLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, paddingRight: 8 },
  iconCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { fontSize: 14, fontWeight: '700' },
  optionDetail: { fontSize: 11, fontWeight: '500', marginTop: 2 },
  error: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  saveBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  saveText: { fontSize: 15, fontWeight: '800' },
});
