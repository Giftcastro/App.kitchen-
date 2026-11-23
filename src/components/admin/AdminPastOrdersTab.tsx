import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, ScrollView, SectionList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { OrderHistoryItem } from '../../types';
import {
  ReportTimeframe,
  belongsInPastOrders,
  customRangeProblem,
  getTodayIsoSAST,
  isInDateRange,
  isInTimeframe,
  mealsAndOrdersLabel,
  sumRevenue,
} from '../../utils/adminMetrics';
import { describeOptions } from '../../utils/menuOptions';

type Period = ReportTimeframe | 'All Time' | 'Custom';
type PresetPeriod = Exclude<Period, 'Custom'>;
const PERIODS: { id: PresetPeriod; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'Today', icon: 'today-outline' },
  { id: 'This Week', icon: 'calendar-outline' },
  { id: 'This Month', icon: 'calendar-number-outline' },
  { id: 'Last 30 Days', icon: 'time-outline' },
  { id: 'All Time', icon: 'layers-outline' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2 Nov 2026" for a YYYY-MM-DD date. */
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${SHORT_MONTHS[m - 1]} ${y}`;
};
const ALL_COMPANIES = 'All Companies';
const PAGE_SIZE = 40;

export interface AdminPastOrdersTabProps {
  /** Opens on today's deliveries, e.g. from the Overview "Delivered" tile. */
  initialPeriod?: PresetPeriod;
}

const formatDateHeading = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso || 'No delivery date';
  return new Date(y, m - 1, d).toLocaleDateString('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const companyOf = (o: OrderHistoryItem) => o.companyName || 'Unassigned';

const matchesSearch = (o: OrderHistoryItem, query: string) => {
  if (!query) return true;
  const haystack = [
    o.orderNumber,
    o.customerName,
    o.customerEmail,
    companyOf(o),
    o.deliveryFloor,
    ...o.items.map((i) => i.menuItem.name),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
};

/**
 * Orders > Past: delivered orders only, newest delivery first, grouped by day.
 * Read-only; delivery status is changed from Orders > Active.
 */
export const AdminPastOrdersTab: React.FC<AdminPastOrdersTabProps> = ({ initialPeriod = 'This Week' }) => {
  const { theme, isDark } = useTheme();
  const { orderHistory } = useCart();

  const [period, setPeriod] = useState<Period>(initialPeriod);
  // The applied custom range; only set once it has passed validation.
  const [customRange, setCustomRange] = useState<{ from: string; to: string } | null>(null);
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [isCustomOpen, setIsCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState('');
  const [draftTo, setDraftTo] = useState('');
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [company, setCompany] = useState<string>(ALL_COMPANIES);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => setPeriod(initialPeriod), [initialPeriod]);
  useEffect(() => setVisibleCount(PAGE_SIZE), [period, customRange, company, search]);

  const today = getTodayIsoSAST();
  const delivered = useMemo(() => orderHistory.filter(belongsInPastOrders), [orderHistory]);

  const matchesPeriod = useCallback(
    (o: OrderHistoryItem, p: Period) => {
      if (p === 'All Time') return true;
      if (p === 'Custom') return !!customRange && isInDateRange(o.targetDeliveryDate, customRange.from, customRange.to);
      return isInTimeframe(o.targetDeliveryDate, p, today);
    },
    [customRange, today]
  );

  const inPeriod = useMemo(() => delivered.filter((o) => matchesPeriod(o, period)), [delivered, period, matchesPeriod]);

  const periodLabel =
    period === 'Custom' && customRange
      ? customRange.from === customRange.to
        ? shortDate(customRange.from)
        : `${shortDate(customRange.from)} – ${shortDate(customRange.to)}`
      : period;

  const openDateModal = () => {
    setRangeError(null);
    setIsCustomOpen(period === 'Custom');
    // Start a new custom range on the 1st of this month through today.
    setDraftFrom(customRange?.from || `${today.slice(0, 8)}01`);
    setDraftTo(customRange?.to || today);
    setIsDateModalOpen(true);
  };

  const choosePeriod = (p: PresetPeriod) => {
    setPeriod(p);
    setIsDateModalOpen(false);
  };

  const applyCustomRange = () => {
    const from = draftFrom.trim();
    const to = draftTo.trim();
    const problem = customRangeProblem(from, to, today);
    if (problem) {
      setRangeError(problem);
      return;
    }
    setCustomRange({ from, to });
    setPeriod('Custom');
    setIsDateModalOpen(false);
  };

  const companies = useMemo(
    () => [ALL_COMPANIES, ...Array.from(new Set(inPeriod.map(companyOf))).sort()],
    [inPeriod]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return inPeriod
      .filter((o) => (company === ALL_COMPANIES || companyOf(o) === company) && matchesSearch(o, query))
      .sort(
        (a, b) =>
          (b.targetDeliveryDate || '').localeCompare(a.targetDeliveryDate || '') ||
          companyOf(a).localeCompare(companyOf(b)) ||
          a.orderNumber.localeCompare(b.orderNumber)
      );
  }, [inPeriod, company, search]);

  const sections = useMemo(() => {
    const byDate = new Map<string, OrderHistoryItem[]>();
    for (const o of filtered.slice(0, visibleCount)) {
      const key = o.targetDeliveryDate || '';
      byDate.set(key, [...(byDate.get(key) || []), o]);
    }
    return Array.from(byDate, ([date, data]) => ({ date, data }));
  }, [filtered, visibleCount]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chip = (label: string, isActive: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        styles.chip,
        isActive
          ? { backgroundColor: theme.primary, borderColor: theme.primary }
          : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
    >
      <Text style={[styles.chipText, { color: isActive ? theme.onPrimary : theme.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderOrder = (o: OrderHistoryItem) => {
    const isOpen = expanded.has(o.id);
    const meals = o.items.reduce((sum, i) => sum + i.quantity, 0);
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => toggle(o.id)}
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.flex}>
            <Text style={[styles.company, { color: theme.textPrimary }]} numberOfLines={1}>
              {companyOf(o)}
            </Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {o.customerName || 'Anonymised customer'} · {o.deliveryFloor}
            </Text>
            <Text style={[styles.meta, { color: theme.textMuted }]} numberOfLines={1}>
              {o.orderNumber}
            </Text>
          </View>
          <View style={styles.cardRight}>
            <Text style={[styles.total, { color: theme.textPrimary }]}>R {o.totalPaid.toFixed(2)}</Text>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>
              {meals} {meals === 1 ? 'meal' : 'meals'}
            </Text>
            {o.rating ? (
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={11} color="#F59E0B" />
                <Text style={[styles.meta, { color: theme.textSecondary }]}>{o.rating.rating}/5</Text>
              </View>
            ) : null}
          </View>
        </View>

        {isOpen && (
          <View style={[styles.details, { borderTopColor: theme.surfaceBorder }]}>
            {o.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Text style={[styles.itemText, { color: theme.textPrimary }]}>
                  {item.quantity} × {item.menuItem.name}
                  {item.size === 'large' ? ' (Large)' : ''}
                </Text>
                {item.selectedOptions && item.selectedOptions.length > 0 ? (
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>{describeOptions(item.selectedOptions)}</Text>
                ) : null}
                {item.selectedAddOns && item.selectedAddOns.length > 0 ? (
                  <Text style={[styles.meta, { color: theme.textSecondary }]}>
                    + {item.selectedAddOns.map((a) => a.name).join(', ')}
                  </Text>
                ) : null}
                {item.allergyNotes ? (
                  <Text style={[styles.meta, { color: theme.error }]}>Allergy: {item.allergyNotes}</Text>
                ) : null}
              </View>
            ))}
            {o.rating?.feedback ? (
              <Text style={[styles.feedback, { color: theme.textSecondary }]}>&quot;{o.rating.feedback}&quot;</Text>
            ) : null}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.controls}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <Ionicons name="search" size={14} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search order number, customer or meal"
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close-circle" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={openDateModal}
          style={[styles.filterBox, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
          accessibilityRole="button"
          accessibilityLabel={`Delivery dates: ${periodLabel}. Tap to change`}
        >
          <Ionicons name="calendar" size={13} color={theme.brandGold} />
          <Text style={[styles.filterBoxText, { color: theme.textPrimary }]} numberOfLines={1}>
            {periodLabel}
          </Text>
          <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
        </TouchableOpacity>

        {companies.length > 2 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {companies.map((c) => chip(c, company === c, () => setCompany(c)))}
          </ScrollView>
        )}

        <Text style={[styles.summary, { color: theme.textSecondary }]}>
          Delivered: {mealsAndOrdersLabel(filtered)} · R {sumRevenue(filtered).toFixed(2)}
        </Text>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(o) => o.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionHeading, { color: theme.brandGold }]}>
            {formatDateHeading(section.date)} · {section.data.length} {section.data.length === 1 ? 'order' : 'orders'}
          </Text>
        )}
        renderItem={({ item }) => renderOrder(item)}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="archive-outline" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>
              No delivered orders match these filters. Orders appear here once marked delivered.
            </Text>
          </View>
        }
        ListFooterComponent={
          filtered.length > visibleCount ? (
            <TouchableOpacity
              onPress={() => setVisibleCount((n) => n + PAGE_SIZE)}
              style={[styles.more, { borderColor: theme.surfaceBorder }]}
            >
              <Text style={[styles.moreText, { color: theme.primary }]}>
                Show more ({filtered.length - visibleCount} left)
              </Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      {/* Delivery date range picker, same pattern as Orders > Active */}
      <Modal visible={isDateModalOpen} transparent animationType="fade" onRequestClose={() => setIsDateModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <BlurView intensity={Platform.OS === 'ios' ? 60 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
          <View style={[styles.pickerCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <View style={{ marginBottom: 12, gap: 2 }}>
              <Text style={[styles.pickerTitle, { color: theme.textPrimary }]}>Filter by Delivery Date</Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary }}>
                Choose a period, or set your own start and end dates
              </Text>
            </View>

            <ScrollView style={{ maxHeight: 440 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {PERIODS.map(({ id, icon }) => {
                const isSel = period === id;
                const count = delivered.filter((o) => matchesPeriod(o, id)).length;
                return (
                  <TouchableOpacity
                    key={id}
                    onPress={() => choosePeriod(id)}
                    style={[
                      styles.pickerRow,
                      {
                        borderColor: isSel ? theme.primary : theme.surfaceBorder,
                        backgroundColor: isSel ? theme.primaryMuted : theme.surface,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSel }}
                  >
                    <View style={[styles.pickerIcon, { backgroundColor: isSel ? theme.primary : theme.chipBg }]}>
                      <Ionicons name={icon} size={16} color={isSel ? theme.textInverse : theme.brandGold} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.pickerRowText, { color: isSel ? theme.primary : theme.textPrimary }]}>{id}</Text>
                      <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 1 }}>
                        {count} delivered {count === 1 ? 'order' : 'orders'}
                      </Text>
                    </View>
                    {isSel && <Ionicons name="checkmark-circle" size={18} color={theme.primary} />}
                  </TouchableOpacity>
                );
              })}

              {/* Custom range: opens two date fields, checked before it is applied */}
              <TouchableOpacity
                onPress={() => {
                  setRangeError(null);
                  setIsCustomOpen((v) => !v);
                }}
                style={[
                  styles.pickerRow,
                  {
                    borderColor: period === 'Custom' || isCustomOpen ? theme.primary : theme.surfaceBorder,
                    backgroundColor: period === 'Custom' ? theme.primaryMuted : theme.surface,
                  },
                ]}
                accessibilityRole="button"
                accessibilityState={{ expanded: isCustomOpen, selected: period === 'Custom' }}
              >
                <View style={[styles.pickerIcon, { backgroundColor: period === 'Custom' ? theme.primary : theme.chipBg }]}>
                  <Ionicons name="options-outline" size={16} color={period === 'Custom' ? theme.textInverse : theme.brandGold} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.pickerRowText, { color: period === 'Custom' ? theme.primary : theme.textPrimary }]}>
                    Custom Range
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 1 }}>
                    {period === 'Custom' && customRange ? periodLabel : 'Pick a start and end date'}
                  </Text>
                </View>
                <Ionicons name={isCustomOpen ? 'chevron-up' : 'chevron-down'} size={16} color={theme.textMuted} />
              </TouchableOpacity>

              {isCustomOpen && (
                <View style={[styles.customBox, { borderColor: theme.surfaceBorder, backgroundColor: theme.surface }]}>
                  <View style={styles.customInputs}>
                    {(
                      [
                        { label: 'From', value: draftFrom, set: setDraftFrom },
                        { label: 'To', value: draftTo, set: setDraftTo },
                      ] as const
                    ).map(({ label, value, set }) => (
                      <View key={label} style={styles.flex}>
                        <Text style={[styles.customLabel, { color: theme.brandGold }]}>{label}</Text>
                        <TextInput
                          value={value}
                          onChangeText={(t) => {
                            set(t.replace(/[^0-9-]/g, '').slice(0, 10));
                            setRangeError(null);
                          }}
                          onSubmitEditing={applyCustomRange}
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor={theme.textMuted}
                          keyboardType="numbers-and-punctuation"
                          maxLength={10}
                          autoCorrect={false}
                          style={[
                            styles.customInput,
                            {
                              color: theme.textPrimary,
                              backgroundColor: theme.inputBackground,
                              borderColor: rangeError ? theme.error : theme.inputBorder,
                            },
                          ]}
                          accessibilityLabel={`${label} date, written YYYY-MM-DD`}
                        />
                      </View>
                    ))}
                  </View>
                  {rangeError ? (
                    <Text style={[styles.rangeError, { color: theme.error }]} accessibilityLiveRegion="polite">
                      {rangeError}
                    </Text>
                  ) : null}
                  <TouchableOpacity
                    onPress={applyCustomRange}
                    style={[styles.applyBtn, { backgroundColor: theme.primary }]}
                    accessibilityRole="button"
                  >
                    <Text style={{ color: theme.onPrimary, fontWeight: '800', fontSize: 13 }}>Apply Range</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity onPress={() => setIsDateModalOpen(false)} style={styles.pickerCloseBtn}>
              <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  controls: { paddingHorizontal: 16, paddingTop: 8, gap: 8 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 13 },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, maxWidth: 220 },
  chipText: { fontSize: 12, fontWeight: '700' },
  filterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  filterBoxText: { flex: 1, fontSize: 12, fontWeight: '600' },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  pickerCard: { width: '100%', maxWidth: 380, borderRadius: 16, borderWidth: 1, padding: 16 },
  pickerTitle: { fontSize: 17, fontWeight: '800' },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 8,
  },
  pickerIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pickerRowText: { fontSize: 13, fontWeight: '700' },
  customBox: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 10, marginBottom: 8 },
  customInputs: { flexDirection: 'row', gap: 10 },
  customLabel: { fontSize: 11, fontWeight: '800', marginBottom: 4 },
  customInput: { height: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 13 },
  rangeError: { fontSize: 12, fontWeight: '600' },
  applyBtn: { alignItems: 'center', paddingVertical: 11, borderRadius: 10 },
  pickerCloseBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  summary: { fontSize: 12, fontWeight: '600' },
  list: { paddingHorizontal: 16, paddingBottom: 40, gap: 8 },
  sectionHeading: { fontSize: 12, fontWeight: '800', marginTop: 12, marginBottom: 2, textTransform: 'uppercase' },
  card: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 8 },
  cardHeader: { flexDirection: 'row', gap: 12 },
  cardRight: { alignItems: 'flex-end', gap: 2 },
  company: { fontSize: 14, fontWeight: '800' },
  meta: { fontSize: 11.5 },
  total: { fontSize: 14, fontWeight: '800' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  details: { borderTopWidth: 1, paddingTop: 8, gap: 6 },
  itemRow: { gap: 1 },
  itemText: { fontSize: 12.5, fontWeight: '600' },
  feedback: { fontSize: 12, fontStyle: 'italic' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  emptyText: { fontSize: 13, textAlign: 'center' },
  more: { alignItems: 'center', paddingVertical: 12, borderRadius: 10, borderWidth: 1, marginTop: 8 },
  moreText: { fontSize: 13, fontWeight: '700' },
});
