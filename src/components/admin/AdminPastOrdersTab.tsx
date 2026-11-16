import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, SectionList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { OrderHistoryItem } from '../../types';
import {
  ReportTimeframe,
  belongsInPastOrders,
  getTodayIsoSAST,
  isInTimeframe,
  mealsAndOrdersLabel,
  sumRevenue,
} from '../../utils/adminMetrics';

type Period = ReportTimeframe | 'All Time';
const PERIODS: Period[] = ['Today', 'This Week', 'This Month', 'Last 30 Days', 'All Time'];
const ALL_COMPANIES = 'All Companies';
const PAGE_SIZE = 40;

export interface AdminPastOrdersTabProps {
  /** Opens on today's deliveries, e.g. from the Overview "Delivered" tile. */
  initialPeriod?: Period;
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
  const { theme } = useTheme();
  const { orderHistory } = useCart();

  const [period, setPeriod] = useState<Period>(initialPeriod);
  const [company, setCompany] = useState<string>(ALL_COMPANIES);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => setPeriod(initialPeriod), [initialPeriod]);
  useEffect(() => setVisibleCount(PAGE_SIZE), [period, company, search]);

  const today = getTodayIsoSAST();
  const delivered = useMemo(() => orderHistory.filter(belongsInPastOrders), [orderHistory]);

  const inPeriod = useMemo(
    () =>
      period === 'All Time'
        ? delivered
        : delivered.filter((o) => isInTimeframe(o.targetDeliveryDate, period, today)),
    [delivered, period, today]
  );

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

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {PERIODS.map((p) => chip(p, period === p, () => setPeriod(p)))}
        </ScrollView>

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
