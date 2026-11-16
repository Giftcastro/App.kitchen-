import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
  Modal,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { shareXlsx } from '../../services/export';
import { buildBusinessReportWorkbook, reportFileName } from '../../services/reportExport';
import {
  CustomerComplaint,
  fetchComplaintsFromDb,
  setComplaintStatusInDb,
} from '../../services/supabaseDataService';
import { complaintCategoryLabel } from '../../utils/complaints';
import { addDaysIso, getTodayIsoSAST, isActiveOrder, isSale, sumMeals } from '../../utils/adminMetrics';
import {
  CHEFS_CHOICE_CATEGORY,
  KpiChange,
  OFF_MENU_CATEGORY,
  REPORT_PERIODS,
  ReportPeriod,
  buildReport,
  companyOfOrder,
  createCategoryResolver,
  periodRange,
  rangeLabel,
} from '../../utils/reportAnalytics';
import { RevenueBarChart, RevenueSharePie } from './ReportCharts';

type DetailTab = 'companies' | 'dishes' | 'kitchen' | 'ratings' | 'complaints';
type PickerKind = 'period' | 'company' | 'category';

interface PickerOption {
  key: string;
  label: string;
  hint?: string;
}

const ALL = '__all__';
const rand = (n: number) => `R ${n.toFixed(2)}`;

const changeLine = (change: KpiChange | undefined, label: string | undefined): string | null => {
  if (!change || !label) return null;
  if (change.pct === null) return `No sales in ${label} to compare`;
  return `${change.pct >= 0 ? '▲' : '▼'} ${Math.abs(change.pct).toFixed(1)}% vs ${label}`;
};

export const AdminReportsTab: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { orderHistory, corporateAccounts, menuItems, categories } = useCart();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';

  const [period, setPeriod] = useState<ReportPeriod>('this_month');
  const [company, setCompany] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [openPicker, setOpenPicker] = useState<PickerKind | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('companies');
  const todayIso = getTodayIsoSAST();

  const [complaints, setComplaints] = useState<CustomerComplaint[]>([]);
  const [complaintFilter, setComplaintFilter] = useState<'open' | 'resolved' | 'all'>('open');

  // Loaded on opening Reports and again whenever Issues is opened, so new complaints appear.
  useEffect(() => {
    if (activeTab === 'complaints' || complaints.length === 0) {
      fetchComplaintsFromDb().then(setComplaints);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleComplaintStatus = async (id: string, status: 'open' | 'resolved') => {
    if (!(await setComplaintStatusInDb(id, status))) {
      Alert.alert('Not Saved', 'The complaint could not be updated. Only an admin can change it.');
      return;
    }
    setComplaints(await fetchComplaintsFromDb());
  };

  const emailCustomer = (c: CustomerComplaint) => {
    const subject = encodeURIComponent(`Your Kitchen Co. complaint ${c.ticketRef}`);
    Linking.openURL(`mailto:${c.customerEmail}?subject=${subject}`).catch(() =>
      Alert.alert('No Email App', `Please email ${c.customerEmail} and quote ${c.ticketRef}.`)
    );
  };

  const orderNumberById = useMemo(
    () => new Map(orderHistory.map((o) => [o.id, o.orderNumber])),
    [orderHistory]
  );
  const visibleComplaints = complaints.filter((c) => complaintFilter === 'all' || c.status === complaintFilter);
  const openComplaints = complaints.filter((c) => c.status === 'open').length;

  const knownCompanies = useMemo(() => corporateAccounts.map((c) => c.companyName), [corporateAccounts]);
  const resolveCategory = useMemo(() => createCategoryResolver(menuItems, categories), [menuItems, categories]);

  // One calculation feeds the blocks, both charts, every list below and the export.
  const report = useMemo(
    () =>
      buildReport(
        orderHistory,
        complaints,
        { period, company, categoryId },
        { todayIso, resolveCategory, knownCompanies, menuItems, categories },
        complaintCategoryLabel
      ),
    [orderHistory, complaints, period, company, categoryId, todayIso, resolveCategory, knownCompanies, menuItems, categories]
  );
  const { totals, comparison } = report;

  const companyOptions: PickerOption[] = useMemo(() => {
    const names = new Set<string>(knownCompanies);
    for (const o of orderHistory) if (isSale(o)) names.add(companyOfOrder(o, knownCompanies));
    return [
      { key: ALL, label: 'All Companies' },
      ...[...names].filter(Boolean).sort((a, b) => a.localeCompare(b)).map((name) => ({ key: name, label: name })),
    ];
  }, [knownCompanies, orderHistory]);

  const categoryOptions: PickerOption[] = useMemo(() => {
    const standard = categories
      .filter((c) => c.menuType === 'standard')
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((c) => ({ key: c.id, label: c.name }));
    const hasOffMenu = orderHistory.some(
      (o) => isSale(o) && o.items.some((i) => resolveCategory(i).id === OFF_MENU_CATEGORY.id)
    );
    return [
      { key: ALL, label: 'All Categories' },
      ...standard,
      { key: CHEFS_CHOICE_CATEGORY.id, label: CHEFS_CHOICE_CATEGORY.name, hint: 'The rotating daily meals' },
      ...(hasOffMenu
        ? [{ key: OFF_MENU_CATEGORY.id, label: OFF_MENU_CATEGORY.name, hint: 'Sold before, since removed from the menu' }]
        : []),
    ];
  }, [categories, orderHistory, resolveCategory]);

  const periodOptions: PickerOption[] = REPORT_PERIODS.map((p) => ({
    key: p.id,
    label: p.label,
    hint: p.id === 'all_time' ? p.hint : `${rangeLabel(periodRange(p.id, todayIso))} · ${p.hint}`,
  }));

  const categoryLabel = categoryOptions.find((c) => c.key === (categoryId ?? ALL))?.label || 'All Categories';

  // Today plus the following six days, whichever period is selected.
  const upcomingDemand = useMemo(() => {
    const lastDay = addDaysIso(todayIso, 6);
    const map = new Map<string, { date: string; count: number }>();
    for (const o of orderHistory) {
      if (!isActiveOrder(o) || o.targetDeliveryDate < todayIso || o.targetDeliveryDate > lastDay) continue;
      if (company !== null && companyOfOrder(o, knownCompanies) !== company) continue;
      const entry = map.get(o.targetDeliveryDate) || { date: o.deliveryDateFormatted || o.targetDeliveryDate, count: 0 };
      entry.count += sumMeals([o]);
      map.set(o.targetDeliveryDate, entry);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, entry]) => entry);
  }, [orderHistory, todayIso, company, knownCompanies]);
  const peakDemand = Math.max(1, ...upcomingDemand.map((d) => d.count));

  const handleExportReport = async () => {
    if (totals.orders === 0 && totals.complaints === 0) {
      Alert.alert('Nothing to Export', 'No orders or complaints match these filters. Choose a longer period or clear a filter.');
      return;
    }
    try {
      const generatedAt = new Date().toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' });
      await shareXlsx(reportFileName(report, todayIso), buildBusinessReportWorkbook(report, generatedAt), 'YKC Business Report');
    } catch {
      Alert.alert('Export Error', 'Could not create the report.');
    }
  };

  const filterChip = (kind: PickerKind, icon: keyof typeof Ionicons.glyphMap, label: string) => (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => setOpenPicker(kind)}
      style={[styles.filterChip, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
      accessibilityRole="button"
      accessibilityLabel={`Filter: ${label}`}
    >
      <Ionicons name={icon} size={13} color={theme.brandGold} />
      <Text style={[styles.filterChipText, { color: theme.textPrimary }]} numberOfLines={1}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
    </TouchableOpacity>
  );

  const kpiCard = (title: string, value: string, subtitle: string | null, highlight = false) => (
    <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: highlight ? theme.primary : theme.surfaceBorder }]}>
      <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>{title}</Text>
      <Text style={[styles.kpiValue, { color: theme.textPrimary }]} numberOfLines={2} adjustsFontSizeToFit>
        {value}
      </Text>
      {subtitle ? (
        <Text style={[styles.kpiSub, { color: theme.textMuted }]} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );

  const picker =
    openPicker === 'period'
      ? { title: 'Delivery Period', sub: 'Orders are counted by the day they are delivered', options: periodOptions, selected: period as string }
      : openPicker === 'company'
      ? { title: 'Filter by Company', sub: 'Show one corporate account, or all of them', options: companyOptions, selected: company ?? ALL }
      : openPicker === 'category'
      ? { title: 'Filter by Menu Category', sub: 'Sales and meals then count that category only', options: categoryOptions, selected: categoryId ?? ALL }
      : null;

  const handlePick = (key: string) => {
    if (openPicker === 'period') setPeriod(key as ReportPeriod);
    if (openPicker === 'company') setCompany(key === ALL ? null : key);
    if (openPicker === 'category') setCategoryId(key === ALL ? null : key);
    setOpenPicker(null);
  };

  const filtersActive = company !== null || categoryId !== null;
  const topDishMeals = report.dishes[0]?.meals || 1;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* 1. Filters: delivery period and company, then menu category and export */}
      <View style={styles.filterRow}>
        {filterChip('period', 'calendar', report.periodLabel)}
        {filterChip('company', 'business', company ?? 'All Companies')}
      </View>
      <View style={styles.filterRow}>
        {filterChip('category', 'restaurant', categoryLabel)}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleExportReport}
          style={[styles.exportBtn, { backgroundColor: theme.brandGold }]}
          accessibilityRole="button"
          accessibilityLabel="Export this report to Excel"
        >
          <Ionicons name="download-outline" size={15} color={theme.onBrandGold} />
          <Text style={[styles.exportBtnText, { color: theme.onBrandGold }]}>Export</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scopeRow}>
        <Text style={[styles.scopeText, { color: theme.textSecondary }]}>
          Deliveries: {report.rangeLabel} · paid orders only
        </Text>
        {filtersActive && (
          <TouchableOpacity
            onPress={() => {
              setCompany(null);
              setCategoryId(null);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={[styles.scopeClear, { color: theme.primary }]}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 2. Four key blocks */}
      <View style={styles.kpiGrid}>
        {kpiCard(
          'Total Sales',
          rand(totals.sales),
          changeLine(comparison?.sales, comparison?.label) ??
            (categoryId ? 'This category\'s share of each order' : `Includes ${rand(totals.deliveryFees)} delivery fees`),
          true
        )}
        {kpiCard(
          'Orders Completed',
          String(totals.delivered),
          `Delivered, of ${totals.orders} paid · ${totals.active} still to deliver`
        )}
        {kpiCard(
          'Avg. Order Value',
          rand(totals.avgOrderValue),
          changeLine(comparison?.avgOrderValue, comparison?.label) ?? `${totals.meals} meals across ${totals.orders} orders`
        )}
        {kpiCard(
          'Top Item',
          report.topItem?.name ?? 'No sales yet',
          report.topItem ? `${report.topItem.meals} meals · ${rand(report.topItem.revenue)}` : null
        )}
      </View>

      {/* 3. Revenue over time */}
      <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Revenue Over Time</Text>
        <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
          Sales in rand per delivery {report.series.granularity}
          {filtersActive ? ` · ${[company, categoryId ? categoryLabel : null].filter(Boolean).join(' · ')}` : ''}
        </Text>
        <RevenueBarChart buckets={report.series.buckets} />
      </View>

      {/* 4. Revenue share by item */}
      <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Revenue Share by Item</Text>
        <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
          The three highest earning dishes, with every other dish grouped as Others
        </Text>
        <RevenueSharePie segments={report.revenueShare} total={totals.sales} />
      </View>

      {/* 5. Detail behind the headline figures */}
      <View style={[styles.segmentTrack, { backgroundColor: theme.chipBg }]}>
        {(['companies', 'dishes', 'kitchen', 'ratings', 'complaints'] as const).map((t) => {
          const isActive = activeTab === t;
          return (
            <TouchableOpacity
              key={t}
              activeOpacity={0.8}
              onPress={() => setActiveTab(t)}
              style={[styles.segmentBtn, isActive && [styles.segmentBtnActive, { backgroundColor: theme.primary }]]}
            >
              <Text
                style={[styles.segmentBtnText, { color: isActive ? theme.textInverse : theme.textSecondary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {t === 'companies'
                  ? 'Companies'
                  : t === 'dishes'
                  ? 'Dishes'
                  : t === 'kitchen'
                  ? 'Kitchen'
                  : t === 'ratings'
                  ? 'Ratings'
                  : `Issues${openComplaints > 0 ? ` (${openComplaints})` : ''}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === 'companies' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Revenue by Company</Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Share of sales for each corporate account, {report.periodLabel.toLowerCase()}
            </Text>
            {report.companies.length === 0 && (
              <Text style={{ fontSize: 12, color: theme.textMuted }}>No sales for these filters.</Text>
            )}
            <View style={styles.barsList}>
              {report.companies.map((c) => (
                <View key={c.name} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={[styles.barAmount, { color: theme.textPrimary }]}>
                      {rand(c.revenue)} ({c.sharePct.toFixed(0)}%)
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View style={[styles.barFill, { width: `${c.sharePct}%`, backgroundColor: theme.primary }]} />
                  </View>
                  <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                    {c.orders} order(s) · {c.meals} meal(s) · average {rand(c.avgOrderValue)}
                    {c.avgRating !== null ? ` · ★ ${c.avgRating.toFixed(1)}` : ''}
                    {c.complaints > 0 ? ` · ${c.complaints} complaint(s)` : ''}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {activeTab === 'dishes' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Dishes by Meals Sold</Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Best seller first. The export adds slowest sellers and dishes nobody ordered.
            </Text>
            {report.dishes.length === 0 && (
              <Text style={{ fontSize: 12, color: theme.textMuted }}>No dishes sold for these filters.</Text>
            )}
            <View style={styles.barsList}>
              {report.dishes.map((dish, idx) => (
                <View key={`${dish.name}-${dish.category}`} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
                      #{idx + 1} {dish.name}
                    </Text>
                    <Text style={[styles.barAmount, { color: theme.textPrimary }]}>
                      {dish.meals} meal(s) · {rand(dish.revenue)}
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View
                      style={[styles.barFill, { width: `${(dish.meals / topDishMeals) * 100}%`, backgroundColor: theme.primary }]}
                    />
                  </View>
                  <Text style={{ fontSize: 11, color: dish.lowRatings + dish.complaints > 0 ? theme.error : theme.textSecondary }}>
                    {dish.category}
                    {dish.avgRating !== null ? ` · ★ ${dish.avgRating.toFixed(1)} from ${dish.ratedOrders}` : ' · not rated yet'}
                    {dish.complaints > 0 ? ` · ${dish.complaints} complaint(s)` : ''}
                  </Text>
                </View>
              ))}
            </View>
            {report.neverOrdered.length > 0 && (
              <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 6 }}>
                Not ordered in this period ({report.neverOrdered.length}):{' '}
                {report.neverOrdered.slice(0, 8).map((d) => d.name).join(', ')}
                {report.neverOrdered.length > 8 ? ` and ${report.neverOrdered.length - 8} more in the export` : ''}
              </Text>
            )}
          </View>
        </View>
      )}

      {activeTab === 'ratings' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Customer Ratings</Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              {totals.avgRating === null
                ? 'No ratings for these filters. Customers rate a meal from the Orders screen once it is marked Delivered.'
                : `Average ${totals.avgRating.toFixed(1)} of 5 from ${totals.ratedOrders} rated order(s). Lowest first; 2 stars or less are highlighted.`}
            </Text>

            {totals.ratedOrders > 0 && (
              <View style={[styles.barsList, { marginBottom: 12 }]}>
                {report.starCounts.map(({ stars, count }) => (
                  <View key={stars} style={styles.barLabelRow}>
                    <Text style={{ width: 70, fontSize: 12, color: theme.textPrimary }}>{'★'.repeat(stars)}</Text>
                    <View style={[styles.barTrack, { flex: 1, marginHorizontal: 8, backgroundColor: theme.chipBg }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${(count / totals.ratedOrders) * 100}%`,
                            backgroundColor: stars <= 2 ? theme.error : theme.primary,
                          },
                        ]}
                      />
                    </View>
                    <Text style={{ width: 24, textAlign: 'right', fontSize: 12, color: theme.textPrimary }}>{count}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.barsList}>
              {report.ratedOrders.map((r) => {
                const isLow = r.stars <= 2;
                return (
                  <View
                    key={r.orderId}
                    style={[styles.barItem, isLow && { borderLeftWidth: 3, borderLeftColor: theme.error, paddingLeft: 8 }]}
                  >
                    <View style={styles.barLabelRow}>
                      <Text style={[styles.barName, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
                        {r.customer} · {r.company}
                      </Text>
                      <Text style={[styles.barAmount, { color: isLow ? theme.error : theme.textPrimary }]}>
                        {'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)} {r.stars}/5
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                      {r.orderNumber} · {r.deliveryDateFormatted} · {r.meals}
                    </Text>
                    <Text style={{ fontSize: 12, color: r.feedback ? theme.textPrimary : theme.textMuted }}>
                      {r.feedback ? `"${r.feedback}"` : 'No comment left'}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {activeTab === 'complaints' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Customer Complaints</Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              {openComplaints} open · {complaints.length} in total, all dates. Customers send these from Profile, Report a Problem.
              {isAdmin ? ' Contact the customer, then mark it resolved.' : ' Only an admin can mark one resolved.'}
            </Text>

            {report.complaintsByCategory.length > 0 && (
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textPrimary }}>
                Top issues, {report.periodLabel.toLowerCase()}:{' '}
                {report.complaintsByCategory.map((c) => `${c.category} (${c.count})`).join(' · ')}
              </Text>
            )}

            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {(['open', 'resolved', 'all'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  onPress={() => setComplaintFilter(f)}
                  style={[
                    styles.timeframePill,
                    complaintFilter === f
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: complaintFilter === f ? theme.textInverse : theme.textPrimary }}>
                    {f === 'open' ? `Open (${openComplaints})` : f === 'resolved' ? 'Resolved' : 'All'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {visibleComplaints.length === 0 && (
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                {complaintFilter === 'open' ? 'No open complaints.' : 'Nothing to show.'}
              </Text>
            )}

            <View style={styles.barsList}>
              {visibleComplaints.map((c) => {
                const orderNumber = c.orderId ? orderNumberById.get(c.orderId) : null;
                return (
                  <View key={c.id} style={styles.barItem}>
                    <View style={styles.barLabelRow}>
                      <Text style={[styles.barName, { color: theme.textPrimary }]}>
                        {complaintCategoryLabel(c.category)} · {c.customerName}
                      </Text>
                      <Text style={[styles.barAmount, { color: c.status === 'open' ? '#E53935' : '#43A047' }]}>
                        {c.status === 'open' ? 'Open' : 'Resolved'}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                      {c.ticketRef} · {new Date(c.createdAt).toLocaleString('en-ZA')}
                      {c.companyName ? ` · ${c.companyName}` : ''}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                      {orderNumber ? `Order ${orderNumber}` : c.orderId ? 'Order no longer listed' : 'Not about one order'}
                      {c.status === 'resolved' && c.resolvedAt ? ` · Resolved ${new Date(c.resolvedAt).toLocaleString('en-ZA')}` : ''}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.textPrimary, marginTop: 2 }}>{c.body}</Text>
                    <Text style={{ fontSize: 11, marginTop: 2, color: c.alertSentAt ? theme.textMuted : '#E53935' }}>
                      {c.alertSentAt
                        ? `Team emailed ${new Date(c.alertSentAt).toLocaleString('en-ZA')}${c.alertStatus ? ` (${c.alertStatus.replace(/^sent to /, 'to ')})` : ''}`
                        : c.alertStatus
                        ? `Team email ${c.alertStatus}. Retried every 15 minutes for 7 days.`
                        : 'Team email pending'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
                      {c.customerEmail ? (
                        <TouchableOpacity onPress={() => emailCustomer(c)}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary }}>Email customer</Text>
                        </TouchableOpacity>
                      ) : null}
                      {isAdmin && (
                        <TouchableOpacity
                          onPress={() => handleComplaintStatus(c.id, c.status === 'open' ? 'resolved' : 'open')}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: c.status === 'open' ? '#43A047' : theme.textSecondary }}>
                            {c.status === 'open' ? 'Mark resolved' : 'Reopen'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {activeTab === 'kitchen' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>7-Day Forward Demand</Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Meals still to deliver from today, {company ?? 'all companies'}. Not affected by the period.
            </Text>
            {upcomingDemand.length === 0 && (
              <Text style={{ fontSize: 12, color: theme.textMuted }}>Nothing scheduled in the next 7 days.</Text>
            )}
            <View style={styles.barsList}>
              {upcomingDemand.map((item) => (
                <View key={item.date} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary }]}>{item.date}</Text>
                    <Text style={[styles.barAmount, { color: theme.textPrimary }]}>{item.count} meals</Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View
                      style={[styles.barFill, { width: `${(item.count / peakDemand) * 100}%`, backgroundColor: theme.primary }]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>Delivery Success</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 }}>
              <View style={[styles.rateCircle, { backgroundColor: theme.successSurface }]}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.success }}>
                  {totals.fulfilmentRate === null ? '—' : `${totals.fulfilmentRate.toFixed(0)}%`}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                  {totals.delivered} delivered · {totals.unfulfilled} reported not delivered
                </Text>
                <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                  {totals.fulfilmentRate === null
                    ? 'No orders delivered or reported missing for these filters yet.'
                    : 'Delivered orders as a share of orders delivered or reported not delivered.'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Filter picker, in the same style as the Orders tab */}
      <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={() => setOpenPicker(null)}>
        <View style={styles.modalBackdrop}>
          <BlurView intensity={Platform.OS === 'ios' ? 60 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
          {picker && (
            <View style={[styles.pickerCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.pickerTitle, { color: theme.textPrimary }]}>{picker.title}</Text>
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginBottom: 12 }}>{picker.sub}</Text>
              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                {picker.options.map((opt) => {
                  const isSelected = picker.selected === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => handlePick(opt.key)}
                      style={[
                        styles.pickerOption,
                        {
                          borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                          backgroundColor: isSelected ? theme.primaryMuted : theme.surface,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary }}>{opt.label}</Text>
                        {opt.hint ? (
                          <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 1 }}>{opt.hint}</Text>
                        ) : null}
                      </View>
                      {isSelected && <Ionicons name="checkmark-circle" size={18} color={theme.primary} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity onPress={() => setOpenPicker(null)} style={styles.pickerClose}>
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 40,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  filterChipText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  scopeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: -4,
  },
  scopeText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  scopeClear: {
    fontSize: 11,
    fontWeight: '800',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 5,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  kpiSub: {
    fontSize: 11,
  },
  segmentTrack: {
    flexDirection: 'row',
    height: 40,
    borderRadius: 20,
    padding: 3,
    marginTop: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  segmentBtnActive: {
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tabContent: {
    gap: 12,
  },
  timeframePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  chartCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  chartHeading: {
    fontSize: 15,
    fontWeight: '800',
  },
  chartSub: {
    fontSize: 11,
    marginTop: -4,
  },
  barsList: {
    gap: 12,
    marginTop: 8,
  },
  barItem: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  barName: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  barAmount: {
    fontSize: 12,
    fontWeight: '700',
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  rateCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  pickerClose: {
    alignItems: 'center',
    paddingTop: 10,
  },
});
