import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';

export const RevenueAnalyticsTab: React.FC = () => {
  const { theme } = useTheme();
  const [isPushingData, setIsPushingData] = useState<boolean>(false);

  const handlePushPowerBI = () => {
    setIsPushingData(true);
    setTimeout(() => {
      setIsPushingData(false);
      Alert.alert(
        'Power BI Pipeline Sync',
        'DirectQuery & Push Dataset updated successfully.\nPayload: 1,840 rows pushed to dataset `KitchenCo_Executive_Prod` in Azure tenant.'
      );
    }, 1200);
  };

  const handleExportCSV = () => {
    Alert.alert(
      'CSV Master Export',
      'Master CSV dataset exported with 3 sheets:\n1. Orders & VAT 15% Breakdown\n2. Corporate Site Batch Deliveries\n3. Chef Daily Prep Manifests',
      [{ text: 'Download CSV' }]
    );
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      {/* 1. Executive Financial Summary (4 Metric Cards) */}
      <View style={styles.metricsGrid}>
        {/* Metric 1: Monthly Revenue */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>GROSS REVENUE (MTD)</Text>
            <Ionicons name="trending-up" size={16} color={theme.success} />
          </View>
          <Text style={[styles.metricValue, { color: theme.primary }]}>R 148,920.00</Text>
          <Text style={[styles.metricSub, { color: theme.success }]}>+18.4% vs last month</Text>
        </View>

        {/* Metric 2: Total Meals */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>MEALS DELIVERED</Text>
            <Ionicons name="restaurant" size={16} color={theme.primary} />
          </View>
          <Text style={[styles.metricValue, { color: theme.textPrimary }]}>1,840</Text>
          <Text style={[styles.metricSub, { color: theme.textSecondary }]}>Avg 92 meals / day</Text>
        </View>

        {/* Metric 3: Top Client */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>TOP CORPORATE HUB</Text>
            <Ionicons name="business" size={16} color={theme.goldWarning} />
          </View>
          <Text style={[styles.metricValueSmall, { color: theme.textPrimary }]}>Intellect Design</Text>
          <Text style={[styles.metricSub, { color: theme.primary }]}>48% of total volume</Text>
        </View>

        {/* Metric 4: Dispute Rate */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>DISPUTE / REFUND RATE</Text>
            <Ionicons name="shield-checkmark" size={16} color={theme.success} />
          </View>
          <Text style={[styles.metricValue, { color: theme.success }]}>0.16%</Text>
          <Text style={[styles.metricSub, { color: theme.textSecondary }]}>3 tickets (all resolved)</Text>
        </View>
      </View>

      {/* 2. Sales & Volume Charting Visualizer */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Daily Revenue (Past 7 Days)</Text>
          <Text style={[styles.cardTag, { color: theme.primary }]}>ZAR Total</Text>
        </View>

        {/* Simulated Bar Chart */}
        <View style={styles.chartContainer}>
          {[
            { day: 'Mon 18', amount: 'R 7.8k', height: 60 },
            { day: 'Tue 19', amount: 'R 8.4k', height: 72 },
            { day: 'Wed 20', amount: 'R 9.1k', height: 85 },
            { day: 'Thu 21', amount: 'R 8.9k', height: 80 },
            { day: 'Fri 22', amount: 'R 9.6k', height: 95 },
            { day: 'Mon 25', amount: 'R 8.2k', height: 68 },
            { day: 'Tue 26', amount: 'R 10.2k', height: 100 },
          ].map((bar, idx) => (
            <View key={idx} style={styles.barCol}>
              <Text style={[styles.barAmount, { color: theme.textSecondary }]}>{bar.amount}</Text>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { height: `${bar.height}%`, backgroundColor: idx === 6 ? theme.primary : theme.primaryMuted },
                  ]}
                />
              </View>
              <Text style={[styles.barDay, { color: theme.textSecondary }]}>{bar.day}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Category Volume Distribution */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Category Volume Distribution</Text>
        <View style={styles.distRows}>
          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Hearty Mains</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '46%', backgroundColor: theme.primary }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>46%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Chef Specials</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '28%', backgroundColor: theme.goldWarning }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>28%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Gourmet Pastas</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '16%', backgroundColor: theme.success }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>16%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Artisan Salads</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '10%', backgroundColor: theme.primaryLight }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>10%</Text>
          </View>
        </View>
      </View>

      {/* 3. Power BI Direct Integration Hub */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.biHeaderLeft}>
            <Ionicons name="bar-chart" size={18} color={theme.goldWarning} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Power BI Direct Integration</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: theme.successSurface }]}>
            <Text style={[styles.statusPillText, { color: theme.success }]}>🟢 Synced</Text>
          </View>
        </View>

        <Text style={[styles.biSub, { color: theme.textSecondary }]}>
          Push dataset pipeline connected to Azure Power BI Service workspace `KitchenCo_Analytics_Live`.
        </Text>

        <View style={[styles.biEmbedPreview, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorderLight }]}>
          <Ionicons name="analytics-outline" size={32} color={theme.primary} />
          <Text style={[styles.embedTitle, { color: theme.textPrimary }]}>Executive Dashboard Embed</Text>
          <Text style={[styles.embedSub, { color: theme.textSecondary }]}>
            Report ID: 994a-810f-2192 (DirectQuery Schema: analytics)
          </Text>
        </View>

        <View style={styles.biActions}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={isPushingData}
            onPress={handlePushPowerBI}
            style={[styles.pushBtn, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.pushBtnText}>
              {isPushingData ? 'Pushing Data...' : 'Trigger Power BI Push API'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleExportCSV}
            style={[styles.exportBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}
          >
            <Ionicons name="download-outline" size={16} color={theme.primary} />
            <Text style={[styles.exportBtnText, { color: theme.textPrimary }]}>Master CSV Export</Text>
          </TouchableOpacity>
        </View>
      </View>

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
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    flex: 1,
    minWidth: '47%',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 4,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  metricValueSmall: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  metricSub: {
    fontSize: 10,
    fontWeight: '600',
  },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  cardTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  chartContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
    paddingTop: 10,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barAmount: {
    fontSize: 9,
    fontWeight: '700',
  },
  barTrack: {
    width: 22,
    height: 80,
    justifyContent: 'flex-end',
    borderRadius: 4,
  },
  barFill: {
    width: '100%',
    borderRadius: 4,
  },
  barDay: {
    fontSize: 9,
    fontWeight: '600',
  },
  distRows: {
    gap: 8,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  distLabel: {
    width: 100,
    fontSize: 12,
    fontWeight: '600',
  },
  distBarTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  distBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  distValue: {
    width: 32,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'right',
  },
  biHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  biSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  biEmbedPreview: {
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    gap: 6,
    marginVertical: 4,
  },
  embedTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  embedSub: {
    fontSize: 11,
  },
  biActions: {
    gap: 8,
    marginTop: 4,
  },
  pushBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  pushBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
  },
  exportBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerSpacing: {
    height: 40,
  },
});
