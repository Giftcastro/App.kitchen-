import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { useDeliveryCalendar } from '../../hooks/useDeliveryCalendar';

interface AdminOverviewTabProps {
  onNavigateToActiveOrders: () => void;
}

export const AdminOverviewTab: React.FC<AdminOverviewTabProps> = ({ onNavigateToActiveOrders }) => {
  const { theme } = useTheme();
  const { orderHistory, corporateAccounts } = useCart();
  const { deliveryDates, selectedDate } = useDeliveryCalendar();

  // Today's ISO date string
  const todayIso = useMemo(() => {
    const now = new Date();
    return now.toISOString().slice(0, 10);
  }, []);

  // Compute key KPIs
  const todaysRevenue = useMemo(() => {
    return orderHistory
      .filter((o) => o.targetDeliveryDate === todayIso || o.targetDeliveryDate === selectedDate)
      .reduce((sum, o) => sum + (o.totalPaid || 0), 0);
  }, [orderHistory, todayIso, selectedDate]);

  const activeOrdersCount = useMemo(() => {
    return orderHistory.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length;
  }, [orderHistory]);

  const totalRevenueAllTime = useMemo(() => {
    return orderHistory.reduce((sum, o) => sum + (o.totalPaid || 0), 0);
  }, [orderHistory]);

  // Future committed revenue: orders from today onwards up to the last orderable date
  const futureCommittedRevenue = useMemo(() => {
    const latestCalendarDate = deliveryDates[deliveryDates.length - 1]?.dateString || '2099-12-31';
    return orderHistory
      .filter(
        (o) =>
          o.targetDeliveryDate >= todayIso &&
          o.targetDeliveryDate <= latestCalendarDate &&
          o.status !== 'cancelled'
      )
      .reduce((sum, o) => sum + (o.totalPaid || 0), 0);
  }, [orderHistory, todayIso, deliveryDates]);

  // Current month revenue
  const monthToDateRevenue = useMemo(() => {
    const currentMonthPrefix = todayIso.slice(0, 7);
    return orderHistory
      .filter((o) => o.targetDeliveryDate?.startsWith(currentMonthPrefix) && o.status !== 'cancelled')
      .reduce((sum, o) => sum + (o.totalPaid || 0), 0);
  }, [orderHistory, todayIso]);

  // Status breakdown
  const preparingCount = orderHistory.filter(
    (o) => o.status === 'kitchen_prepping' || o.status === 'paid_scheduled'
  ).length;
  const outForDeliveryCount = orderHistory.filter((o) => o.status === 'out_for_delivery').length;
  const deliveredCount = orderHistory.filter((o) => o.status === 'delivered').length;

  const renderKpiCard = (emoji: string, title: string, value: string, subtitle?: string, highlight?: boolean) => (
    <View
      style={[
        styles.kpiCard,
        {
          backgroundColor: theme.surface,
          borderColor: highlight ? theme.primary : theme.surfaceBorder,
        },
      ]}
    >
      <View style={styles.kpiHeaderRow}>
        <Text style={styles.kpiEmoji}>{emoji}</Text>
        <Text style={[styles.kpiTitle, { color: theme.textSecondary }]} numberOfLines={2}>
          {title}
        </Text>
      </View>
      <Text style={[styles.kpiValue, { color: highlight ? theme.primary : theme.textPrimary }]}>
        {value}
      </Text>
      {subtitle && <Text style={[styles.kpiSubtitle, { color: theme.textMuted }]}>{subtitle}</Text>}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      {/* 1. Header Banner */}
      <View style={[styles.heroBanner, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
        <View style={styles.heroTextCol}>
          <Text style={[styles.heroCaption, { color: theme.brandGold }]}>Central Operations Hub</Text>
          <Text style={[styles.heroHeading, { color: theme.textPrimary }]}>
            Upcoming Revenue & Kitchen Velocity
          </Text>
          <Text style={[styles.heroSub, { color: theme.textSecondary }]}>
            Forward projection across active corporate drops through {deliveryDates[deliveryDates.length - 1]?.fullFormattedDate || 'next cycle'}.
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onNavigateToActiveOrders}
          style={[styles.heroActionBtn, { backgroundColor: theme.primary }]}
        >
          <Text style={[styles.heroActionText, { color: theme.textInverse }]}>Active Queue →</Text>
        </TouchableOpacity>
      </View>

      {/* 2. 2x2 KPI Grid */}
      <View style={styles.gridContainer}>
        {renderKpiCard('💰', "Today's Deliveries Revenue", `R ${todaysRevenue.toFixed(2)}`, '12:00 PM dropoff scheduled')}
        {renderKpiCard('🔥', 'Active Orders Queue', `${activeOrdersCount} orders`, `${preparingCount} in prep`, true)}
        {renderKpiCard('💎', 'Future Committed Revenue', `R ${futureCommittedRevenue.toFixed(2)}`, 'All upcoming booking slots')}
        {renderKpiCard('📈', 'Month to Date Revenue', `R ${monthToDateRevenue.toFixed(2)}`, 'Current calendar month')}
      </View>

      {/* 3. Operational Dispatch Pipeline Summary */}
      <View style={[styles.pipelineCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
          Live Kitchen Fulfillment Pipeline
        </Text>
        <Text style={[styles.sectionSubtitle, { color: theme.textSecondary }]}>
          Status lifecycle progresses automatically at 10:00 AM on delivery day.
        </Text>

        <View style={styles.stageCardsRow}>
          {/* Stage 1: Preparing */}
          <View style={[styles.stageCard, { backgroundColor: theme.surfaceElevated, borderColor: '#1E88E5' }]}>
            <View style={[styles.stageBadge, { backgroundColor: 'rgba(30, 136, 229, 0.15)' }]}>
              <Ionicons name="restaurant" size={14} color="#1E88E5" />
              <Text style={[styles.stageBadgeText, { color: '#1E88E5' }]}>Preparing</Text>
            </View>
            <Text style={[styles.stageCount, { color: theme.textPrimary }]}>{preparingCount}</Text>
            <Text style={[styles.stageDesc, { color: theme.textMuted }]}>Kitchen Batching</Text>
          </View>

          {/* Stage 2: Out for Delivery */}
          <View style={[styles.stageCard, { backgroundColor: theme.surfaceElevated, borderColor: '#FB8C00' }]}>
            <View style={[styles.stageBadge, { backgroundColor: 'rgba(251, 140, 0, 0.15)' }]}>
              <Ionicons name="bicycle" size={14} color="#FB8C00" />
              <Text style={[styles.stageBadgeText, { color: '#FB8C00' }]}>Out for Delivery</Text>
            </View>
            <Text style={[styles.stageCount, { color: theme.textPrimary }]}>{outForDeliveryCount}</Text>
            <Text style={[styles.stageDesc, { color: theme.textMuted }]}>En Route to Dropoff</Text>
          </View>

          {/* Stage 3: Delivered */}
          <View style={[styles.stageCard, { backgroundColor: theme.surfaceElevated, borderColor: '#43A047' }]}>
            <View style={[styles.stageBadge, { backgroundColor: 'rgba(67, 160, 71, 0.15)' }]}>
              <Ionicons name="checkmark-circle" size={14} color="#43A047" />
              <Text style={[styles.stageBadgeText, { color: '#43A047' }]}>Delivered</Text>
            </View>
            <Text style={[styles.stageCount, { color: theme.textPrimary }]}>{deliveredCount}</Text>
            <Text style={[styles.stageDesc, { color: theme.textMuted }]}>Completed Drops</Text>
          </View>
        </View>

        {/* Action button to open Active Orders */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onNavigateToActiveOrders}
          style={[styles.manageBtn, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}
        >
          <Ionicons name="list" size={16} color={theme.primary} />
          <Text style={[styles.manageBtnText, { color: theme.primary }]}>
            Manage Active Deliveries & Batch Confirmations ({activeOrdersCount})
          </Text>
        </TouchableOpacity>
      </View>

      {/* 4. Connected Corporate Accounts Overview */}
      <View style={[styles.pipelineCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
            Corporate Partner Accounts
          </Text>
          <Text style={[styles.countBadge, { color: theme.brandGold }]}>
            {corporateAccounts.length} Active
          </Text>
        </View>

        {corporateAccounts.map((corp) => (
          <View key={corp.id} style={[styles.corpRow, { borderBottomColor: theme.surfaceBorder }]}>
            <View style={styles.corpInfo}>
              <Text style={[styles.corpName, { color: theme.textPrimary }]}>{corp.companyName}</Text>
              <Text style={[styles.corpMeta, { color: theme.textSecondary }]}>
                {corp.locations[0] || 'Office Location'} • {corp.activeUsersCount} registered users
              </Text>
            </View>
            <View style={[styles.benefitChip, { backgroundColor: theme.chipBg }]}>
              <Text style={[styles.benefitText, { color: theme.textPrimary }]}>
                {corp.discountValue ? `${corp.discountValue}% Off` : 'Subsidized'}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  heroBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroTextCol: {
    flex: 1,
    gap: 3,
  },
  heroCaption: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  heroHeading: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  heroActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  heroActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  gridContainer: {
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
    gap: 6,
  },
  kpiHeaderRow: {
    gap: 4,
  },
  kpiEmoji: {
    fontSize: 18,
  },
  kpiTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  kpiSubtitle: {
    fontSize: 11,
  },
  pipelineCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionSubtitle: {
    fontSize: 12,
    marginTop: -6,
  },
  countBadge: {
    fontSize: 12,
    fontWeight: '800',
  },
  stageCardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stageCard: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    gap: 4,
  },
  stageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stageBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  stageCount: {
    fontSize: 18,
    fontWeight: '800',
  },
  stageDesc: {
    fontSize: 10,
    textAlign: 'center',
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  manageBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  corpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  corpInfo: {
    flex: 1,
    gap: 2,
  },
  corpName: {
    fontSize: 14,
    fontWeight: '700',
  },
  corpMeta: {
    fontSize: 12,
  },
  benefitChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  benefitText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
