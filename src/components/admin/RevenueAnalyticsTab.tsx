import React, { useState, useMemo } from 'react';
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

type TimeframeOption = '7d' | '30d' | 'quarter' | 'ytd';

export const RevenueAnalyticsTab: React.FC = () => {
  const { theme, isDark } = useTheme();
  const [selectedTimeframe, setSelectedTimeframe] = useState<TimeframeOption>('7d');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [isPushingData, setIsPushingData] = useState<boolean>(false);

  const categoriesList = [
    { id: 'all', name: 'All Categories' },
    { id: 'ciao_italy', name: 'Ciao Italy' },
    { id: 'chefs_choice', name: "Chef's Choice" },
    { id: 'stir_fry', name: 'Stir Fry' },
    { id: 'burger_bar', name: 'Burger Bar' },
    { id: 'salad_bar', name: 'Salad Bar' },
    { id: 'ramen_bowls', name: 'Ramen Bowls' },
    { id: 'vegan_meals', name: 'Vegan' },
  ];

  // Dynamic analytics data based on timeframe & category filter
  const analyticsData = useMemo(() => {
    const multiplier =
      selectedTimeframe === '7d'
        ? 1
        : selectedTimeframe === '30d'
        ? 4.2
        : selectedTimeframe === 'quarter'
        ? 12.8
        : 48.0;

    const baseRev = selectedCategoryFilter === 'all' ? 38400 : 9600;
    const grossRevenue = baseRev * multiplier;
    const baseMeals = selectedCategoryFilter === 'all' ? 480 : 120;
    const totalMeals = Math.floor(baseMeals * multiplier);

    return {
      grossRevenueFormatted: `R ${grossRevenue.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      totalMeals: totalMeals.toLocaleString('en-ZA'),
      avgMealsPerDay: Math.floor(totalMeals / (selectedTimeframe === '7d' ? 5 : 20)),
      growthPct: selectedTimeframe === '7d' ? '+14.8%' : '+22.4%',
    };
  }, [selectedTimeframe, selectedCategoryFilter]);

  const handlePushPowerBI = () => {
    setIsPushingData(true);
    setTimeout(() => {
      setIsPushingData(false);
      Alert.alert(
        'Power BI DirectQuery Pipeline Sync',
        `DirectQuery dataset updated successfully.\nPayload: ${analyticsData.totalMeals} rows pushed to dataset 'KitchenCo_Executive_Prod' in Microsoft Fabric tenant.`
      );
    }, 1000);
  };

  const handleExportCSV = () => {
    Alert.alert(
      'CSV Master Export',
      `Master CSV dataset (${selectedTimeframe.toUpperCase()} window) exported with 3 sheets:\n1. Orders & 15% VAT Invoices\n2. Corporate Distance & Tier Manifests\n3. Chef Daily Batch Quantities`,
      [{ text: 'Download CSV' }]
    );
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      {/* 1. Timeframe Filter Toolbar */}
      <View style={[styles.timeframeSegment, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        {[
          { key: '7d', label: 'Past 7 Days' },
          { key: '30d', label: 'Past 30 Days' },
          { key: 'quarter', label: 'This Quarter' },
          { key: 'ytd', label: 'Year-to-Date' },
        ].map((tf) => (
          <TouchableOpacity
            key={tf.key}
            activeOpacity={0.8}
            onPress={() => setSelectedTimeframe(tf.key as TimeframeOption)}
            style={[
              styles.timeframeBtn,
              selectedTimeframe === tf.key && {
                backgroundColor: isDark ? '#FFFFFF' : '#000000',
              },
            ]}
          >
            <Text
              style={[
                styles.timeframeText,
                { color: theme.textSecondary },
                selectedTimeframe === tf.key && {
                  color: isDark ? '#000000' : '#FFFFFF',
                  fontWeight: '800',
                },
              ]}
            >
              {tf.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 2. Horizontal Category Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catChipsRow}>
        {categoriesList.map((cat) => {
          const isSelected = selectedCategoryFilter === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.8}
              onPress={() => setSelectedCategoryFilter(cat.id)}
              style={[
                styles.catChip,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.surfaceBorder,
                },
                isSelected && {
                  backgroundColor: theme.primaryMuted,
                  borderColor: theme.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.catChipText,
                  { color: theme.textSecondary },
                  isSelected && { color: theme.primary, fontWeight: '800' },
                ]}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* 3. Executive Financial KPI Cards */}
      <View style={styles.metricsGrid}>
        {/* Metric 1: Revenue */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>GROSS SALES</Text>
            <Ionicons name="trending-up" size={16} color={theme.success} />
          </View>
          <Text style={[styles.metricValue, { color: theme.primary }]}>
            {analyticsData.grossRevenueFormatted}
          </Text>
          <Text style={[styles.metricSub, { color: theme.success }]}>{analyticsData.growthPct} vs prev period</Text>
        </View>

        {/* Metric 2: Meals Delivered */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>MEALS DISPATCHED</Text>
            <Ionicons name="restaurant" size={16} color={theme.primary} />
          </View>
          <Text style={[styles.metricValue, { color: theme.textPrimary }]}>
            {analyticsData.totalMeals}
          </Text>
          <Text style={[styles.metricSub, { color: theme.textSecondary }]}>
            ~{analyticsData.avgMealsPerDay} meals / weekday
          </Text>
        </View>

        {/* Metric 3: Top Client */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>TOP CORPORATE HUB</Text>
            <Ionicons name="business" size={16} color={theme.goldWarning} />
          </View>
          <Text style={[styles.metricValueSmall, { color: theme.textPrimary }]}>Intellect Design</Text>
          <Text style={[styles.metricSub, { color: theme.primary }]}>8km • Tier 1 (R100)</Text>
        </View>

        {/* Metric 4: Dispute / Loss Rate */}
        <View style={[styles.metricCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.metricHeader}>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>DISPUTE RATE</Text>
            <Ionicons name="shield-checkmark" size={16} color={theme.success} />
          </View>
          <Text style={[styles.metricValue, { color: theme.success }]}>0.12%</Text>
          <Text style={[styles.metricSub, { color: theme.textSecondary }]}>Zero-waste batch drops</Text>
        </View>
      </View>

      {/* 4. Sales & Volume Charting Visualizer */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Daily Batch Sales (ZAR)</Text>
          <Text style={[styles.cardTag, { color: theme.primary }]}>12:00 PM SAST Drops</Text>
        </View>

        {/* Simulated Bar Chart */}
        <View style={styles.chartContainer}>
          {[
            { day: 'Mon 24', amount: 'R 7.8k', height: 60 },
            { day: 'Tue 25', amount: 'R 8.4k', height: 72 },
            { day: 'Wed 26', amount: 'R 9.1k', height: 85 },
            { day: 'Thu 27', amount: 'R 8.9k', height: 80 },
            { day: 'Fri 28', amount: 'R 9.6k', height: 95 },
            { day: 'Mon 31', amount: 'R 8.2k', height: 68 },
            { day: 'Tue 1', amount: 'R 10.2k', height: 100 },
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

      {/* 5. Category Volume Breakdown */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Category Volume Distribution</Text>
        <View style={styles.distRows}>
          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Ciao Italy (Pasta)</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '38%', backgroundColor: theme.primary }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>38%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Chef's Choice Cycles</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '32%', backgroundColor: theme.goldWarning }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>32%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Burger Bar</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '18%', backgroundColor: theme.success }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>18%</Text>
          </View>

          <View style={styles.distRow}>
            <Text style={[styles.distLabel, { color: theme.textPrimary }]}>Salad Bar & Bowls</Text>
            <View style={[styles.distBarTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View style={[styles.distBarFill, { width: '12%', backgroundColor: theme.primaryLight }]} />
            </View>
            <Text style={[styles.distValue, { color: theme.textPrimary }]}>12%</Text>
          </View>
        </View>
      </View>

      {/* 6. Power BI Direct Integration Hub */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.biHeaderLeft}>
            <Ionicons name="bar-chart" size={18} color={theme.goldWarning} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Power BI Direct Integration</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: theme.successSurface }]}>
            <Text style={[styles.statusPillText, { color: theme.success }]}>Online Sync</Text>
          </View>
        </View>

        <Text style={[styles.biDesc, { color: theme.textSecondary }]}>
          Realtime telemetry pipeline connected to Microsoft Azure Power BI service workspace `KitchenCo_Corp_BI`.
        </Text>

        <View style={styles.biActionsRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handlePushPowerBI}
            style={[styles.biPushBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
            disabled={isPushingData}
          >
            <Ionicons name="cloud-upload" size={16} color={isDark ? '#000000' : '#FFFFFF'} />
            <Text style={[styles.biPushBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
              {isPushingData ? 'Syncing...' : 'Push to Power BI'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleExportCSV}
            style={[styles.exportCsvBtn, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}
          >
            <Ionicons name="download-outline" size={16} color={theme.textPrimary} />
            <Text style={[styles.exportCsvBtnText, { color: theme.textPrimary }]}>Export CSV</Text>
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
  timeframeSegment: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  timeframeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeframeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  catChipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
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
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  metricValueSmall: {
    fontSize: 15,
    fontWeight: '800',
  },
  metricSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 15,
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
    height: 140,
    paddingTop: 10,
  },
  barCol: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  barAmount: {
    fontSize: 9,
    fontWeight: '700',
  },
  barTrack: {
    height: 90,
    width: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  barDay: {
    fontSize: 10,
    fontWeight: '600',
  },
  distRows: {
    gap: 10,
  },
  distRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  distLabel: {
    width: 120,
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
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
  },
  biHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  biDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  biActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  biPushBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  biPushBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  exportCsvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  exportCsvBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footerSpacing: {
    height: 30,
  },
});
