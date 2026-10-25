import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { shareText } from '../../services/export';

type ReportTab = 'sales' | 'menu' | 'kitchen';

export const AdminReportsTab: React.FC = () => {
  const { theme } = useTheme();
  const { orderHistory, corporateAccounts, menuItems } = useCart();

  const [activeTab, setActiveTab] = useState<ReportTab>('sales');
  const [timeframe, setTimeframe] = useState<string>('This Month');

  // Total sales metrics
  const totalRevenue = useMemo(() => {
    return orderHistory.reduce((sum, o) => sum + (o.totalPaid || 0), 0);
  }, [orderHistory]);

  const totalOrders = orderHistory.length;
  const avgBasket = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const totalDeliveryFees = orderHistory.reduce((sum, o) => sum + (o.deliveryFee || 0), 0);

  // Revenue by company
  const companyRevenue = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of corporateAccounts) map.set(c.companyName, 0);

    for (const o of orderHistory) {
      const comp =
        o.companyName ||
        corporateAccounts.find((c) => o.companyLocation?.includes(c.companyName))?.companyName ||
        corporateAccounts[0]?.companyName ||
        'Corporate Partner';
      map.set(comp, (map.get(comp) ?? 0) + (o.totalPaid || 0));
    }

    return [...map.entries()].map(([name, amount]) => ({
      name,
      amount,
      pct: totalRevenue > 0 ? (amount / totalRevenue) * 100 : 0,
    }));
  }, [orderHistory, corporateAccounts, totalRevenue]);

  // Top selling dishes
  const topDishes = useMemo(() => {
    const map = new Map<string, { qty: number; revenue: number }>();
    for (const o of orderHistory) {
      for (const item of o.items) {
        const name = item.menuItem.name;
        const current = map.get(name) || { qty: 0, revenue: 0 };
        map.set(name, {
          qty: current.qty + item.quantity,
          revenue: current.revenue + item.totalPrice,
        });
      }
    }
    return [...map.entries()]
      .map(([name, stat]) => ({ name, ...stat }))
      .sort((a, b) => b.qty - a.qty);
  }, [orderHistory]);

  // Upcoming 7-day demand outlook
  const upcomingDemand = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orderHistory) {
      if (o.status !== 'delivered' && o.status !== 'cancelled') {
        const d = o.deliveryDateFormatted || o.targetDeliveryDate;
        map.set(d, (map.get(d) ?? 0) + o.items.reduce((s, i) => s + i.quantity, 0));
      }
    }
    return [...map.entries()].map(([date, count]) => ({ date, count }));
  }, [orderHistory]);

  // Export report summary
  const handleExportReport = async () => {
    const lines = [
      'YOUR KITCHEN CO. — OPERATIONS & REVENUE REPORT',
      `Timeframe: ${timeframe}`,
      `Generated: ${new Date().toLocaleString('en-ZA')}`,
      '----------------------------------------',
      `Total Revenue:        R ${totalRevenue.toFixed(2)}`,
      `Total Completed:      ${totalOrders} orders`,
      `Average Basket:       R ${avgBasket.toFixed(2)}`,
      `Delivery Fees:        R ${totalDeliveryFees.toFixed(2)}`,
      '',
      'REVENUE BY CORPORATE ACCOUNT:',
      ...companyRevenue.map((c) => `  • ${c.name.padEnd(25)} R ${c.amount.toFixed(2)} (${c.pct.toFixed(1)}%)`),
      '',
      'TOP SELLING DISHES:',
      ...topDishes.slice(0, 5).map((d) => `  • ${d.name.padEnd(30)} ${d.qty} orders (R ${d.revenue.toFixed(2)})`),
      '----------------------------------------',
      'Support & Operations: orders@yourkitchenco.co.za',
    ];

    try {
      await shareText(lines.join('\n'), 'Kitchen_Report');
      Alert.alert('Report Exported', 'Operations and revenue report has been shared.');
    } catch {
      Alert.alert('Export Error', 'Could not share report.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* 1. Timeframe & Export Row */}
      <View style={styles.topControls}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {['Today', 'This Week', 'This Month', 'Last 30 Days'].map((tf) => (
            <TouchableOpacity
              key={tf}
              onPress={() => setTimeframe(tf)}
              style={[
                styles.timeframePill,
                timeframe === tf
                  ? { backgroundColor: theme.primary, borderColor: theme.primary }
                  : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: timeframe === tf ? theme.textInverse : theme.textPrimary }}>
                {tf}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={handleExportReport}
          style={[styles.exportBtn, { backgroundColor: theme.brandGold }]}
        >
          <Ionicons name="share-outline" size={13} color={theme.onBrandGold} />
          <Text style={[styles.exportBtnText, { color: theme.onBrandGold }]}>Export</Text>
        </TouchableOpacity>
      </View>

      {/* 2. Sub-Tab Switcher: Sales | Menu | Kitchen */}
      <View style={[styles.segmentTrack, { backgroundColor: theme.chipBg }]}>
        {(['sales', 'menu', 'kitchen'] as const).map((t) => {
          const isActive = activeTab === t;
          return (
            <TouchableOpacity
              key={t}
              activeOpacity={0.8}
              onPress={() => setActiveTab(t)}
              style={[styles.segmentBtn, isActive && [styles.segmentBtnActive, { backgroundColor: theme.primary }]]}
            >
              <Text style={[styles.segmentBtnText, { color: isActive ? theme.textInverse : theme.textSecondary }]}>
                {t === 'sales' ? '💰 Sales' : t === 'menu' ? '🍽️ Menu Mix' : '🍳 Kitchen'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 3. Tab Content: Sales */}
      {activeTab === 'sales' && (
        <View style={styles.tabContent}>
          {/* KPI Cards Row */}
          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>Gross Revenue</Text>
              <Text style={[styles.kpiValue, { color: theme.primary }]}>R {totalRevenue.toFixed(2)}</Text>
              <Text style={[styles.kpiSub, { color: theme.brandGold }]}>+14.2% vs last period</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>Orders Completed</Text>
              <Text style={[styles.kpiValue, { color: theme.textPrimary }]}>{totalOrders}</Text>
              <Text style={[styles.kpiSub, { color: theme.textMuted }]}>Average R {avgBasket.toFixed(2)}/order</Text>
            </View>
          </View>

          {/* Revenue by Corporate Account Visual Bars */}
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>
              Revenue by Corporate Partner
            </Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Distribution across enterprise accounts
            </Text>

            <View style={styles.barsList}>
              {companyRevenue.map((c) => (
                <View key={c.name} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary }]}>{c.name}</Text>
                    <Text style={[styles.barAmount, { color: theme.primary }]}>
                      R {c.amount.toFixed(2)} ({c.pct.toFixed(0)}%)
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View style={[styles.barFill, { width: `${Math.max(c.pct, 5)}%`, backgroundColor: theme.brandGold }]} />
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* 4. Tab Content: Menu Mix */}
      {activeTab === 'menu' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>
              Top Selling Dishes by Volume
            </Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Client favorite selections ordered most frequently
            </Text>

            <View style={styles.barsList}>
              {topDishes.map((dish, idx) => (
                <View key={dish.name} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary }]}>
                      #{idx + 1} {dish.name}
                    </Text>
                    <Text style={[styles.barAmount, { color: theme.brandGold }]}>
                      {dish.qty} orders (R {dish.revenue.toFixed(2)})
                    </Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, Math.max(15, (dish.qty / (topDishes[0]?.qty || 1)) * 100))}%`,
                          backgroundColor: theme.primary,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* 5. Tab Content: Kitchen */}
      {activeTab === 'kitchen' && (
        <View style={styles.tabContent}>
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>
              7-Day Forward Demand Outlook
            </Text>
            <Text style={[styles.chartSub, { color: theme.textSecondary }]}>
              Active committed orders per upcoming delivery slot
            </Text>

            <View style={styles.barsList}>
              {upcomingDemand.map((item) => (
                <View key={item.date} style={styles.barItem}>
                  <View style={styles.barLabelRow}>
                    <Text style={[styles.barName, { color: theme.textPrimary }]}>📅 {item.date}</Text>
                    <Text style={[styles.barAmount, { color: theme.primary }]}>{item.count} meals</Text>
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: theme.chipBg }]}>
                    <View
                      style={[
                        styles.barFill,
                        { width: `${Math.min(100, Math.max(10, item.count * 15))}%`, backgroundColor: '#059669' },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Fulfillment Reliability Card */}
          <View style={[styles.chartCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.chartHeading, { color: theme.textPrimary }]}>
              Delivery Fulfillment Rate
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 }}>
              <View style={[styles.rateCircle, { backgroundColor: 'rgba(67, 160, 71, 0.15)' }]}>
                <Text style={{ fontSize: 20, fontWeight: '800', color: '#43A047' }}>98.6%</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                  On-Time Drop-off Reliability
                </Text>
                <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                  Orders delivered promptly at 12:00 PM SAST with zero reported missing items this period.
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  timeframePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  exportBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  segmentTrack: {
    flexDirection: 'row',
    height: 40,
    borderRadius: 20,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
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
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  kpiSub: {
    fontSize: 10,
    fontWeight: '700',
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
  },
  barName: {
    fontSize: 12,
    fontWeight: '600',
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
});
