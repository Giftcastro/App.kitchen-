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
import { useCart } from '../../context/CartContext';
import { OrderStatus } from '../../types';

type DateWindowTab = 'today' | 'tomorrow' | 'day_after';

export const DailyDispatchTab: React.FC = () => {
  const { theme } = useTheme();
  const { getAggregatedPrepSheet, getBatchSiteGroups, updateBatchStatus } = useCart();

  const [dateTab, setDateTab] = useState<DateWindowTab>('today');
  const [expandedSites, setExpandedSites] = useState<Record<string, boolean>>({
    site_intellect_fl3: true,
  });

  const targetDateString = useMemo(() => {
    const today = new Date();
    if (dateTab === 'tomorrow') today.setDate(today.getDate() + 1);
    if (dateTab === 'day_after') today.setDate(today.getDate() + 2);
    return today.toISOString().split('T')[0];
  }, [dateTab]);

  const prepItems = getAggregatedPrepSheet(targetDateString);
  const siteGroups = getBatchSiteGroups(targetDateString);
  const totalMealsCount = prepItems.reduce((sum, item) => sum + item.totalQuantity, 0);

  const toggleSiteExpand = (siteId: string) => {
    setExpandedSites((prev) => ({
      ...prev,
      [siteId]: !prev[siteId],
    }));
  };

  const handlePrintPrepSheet = () => {
    Alert.alert(
      'Export Kitchen Prep Sheet',
      `Production sheet for ${targetDateString} (${totalMealsCount} total meals) formatted for thermal kitchen printer.\nPDF dispatched to kitchen print queue.`,
      [{ text: 'OK' }]
    );
  };

  const handleToggleBatchStatus = async (siteId: string, currentStatus: OrderStatus) => {
    let nextStatus: OrderStatus = 'out_for_delivery';
    if (currentStatus === 'kitchen_prepping' || currentStatus === 'paid_scheduled') {
      nextStatus = 'out_for_delivery';
    } else if (currentStatus === 'out_for_delivery') {
      nextStatus = 'delivered';
    } else {
      nextStatus = 'out_for_delivery';
    }

    await updateBatchStatus(siteId, nextStatus);

    Alert.alert(
      'Batch Status Updated',
      `All associated orders for this building drop have transitioned to '${nextStatus.replace('_', ' ').toUpperCase()}'. Realtime customer dispatch alerts sent.`
    );
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      {/* 1. Date Window Selector (3 Tabs) */}
      <View style={[styles.dateSegment, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setDateTab('today')}
          style={[
            styles.dateTabBtn,
            dateTab === 'today' && {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.dateTabText,
              { color: theme.textSecondary },
              dateTab === 'today' && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            Today's Drop (12:00 PM)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setDateTab('tomorrow')}
          style={[
            styles.dateTabBtn,
            dateTab === 'tomorrow' && {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.dateTabText,
              { color: theme.textSecondary },
              dateTab === 'tomorrow' && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            Tomorrow's Prep
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setDateTab('day_after')}
          style={[
            styles.dateTabBtn,
            dateTab === 'day_after' && {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.primary,
            },
          ]}
        >
          <Text
            style={[
              styles.dateTabText,
              { color: theme.textSecondary },
              dateTab === 'day_after' && { color: theme.primary, fontWeight: '800' },
            ]}
          >
            Day After Next
          </Text>
        </TouchableOpacity>
      </View>

      {/* 2. Aggregated Production Sheet (Kitchen View) */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.headerTitleCol}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Aggregated Kitchen Prep Sheet
            </Text>
            <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
              {totalMealsCount} Total Portions Scheduled across corporate parks
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handlePrintPrepSheet}
            style={[styles.printBtn, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}
          >
            <Ionicons name="print-outline" size={16} color={theme.primary} />
            <Text style={[styles.printBtnText, { color: theme.primary }]}>Print Sheet</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.prepList}>
          {prepItems.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No meals scheduled for production on this date.</Text>
          ) : (
            prepItems.map((item) => (
              <View key={item.dishId} style={[styles.prepRow, { borderBottomColor: theme.surfaceBorder }]}>
                <View style={styles.prepLeft}>
                  <Text style={[styles.prepQuantity, { color: theme.primary }]}>
                    {item.totalQuantity}x
                  </Text>
                  <View style={styles.prepTitleCol}>
                    <Text style={[styles.prepDishName, { color: theme.textPrimary }]}>
                      {item.dishName}
                    </Text>
                    <Text style={[styles.prepCategory, { color: theme.textSecondary }]}>
                      {item.categoryName}
                    </Text>
                  </View>
                </View>

                {item.allergyFlagsCount > 0 && (
                  <View style={[styles.allergyBadge, { backgroundColor: theme.goldWarningSurface }]}>
                    <Ionicons name="alert-circle" size={12} color={theme.goldWarning} />
                    <Text style={[styles.allergyBadgeText, { color: theme.goldWarning }]}>
                      {item.allergyFlagsCount}x Allergy Alert
                    </Text>
                  </View>
                )}
              </View>
            ))
          )}
        </View>
      </View>

      {/* 3. Corporate Site Logistics & Dispatch Cards */}
      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
        CORPORATE DROP-OFF HUBS & BATCH MANIFESTS
      </Text>

      {siteGroups.map((site) => {
        const isExpanded = expandedSites[site.id];
        const isDelivered = site.status === 'delivered';
        const isOutForDelivery = site.status === 'out_for_delivery';

        return (
          <View
            key={site.id}
            style={[styles.siteCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
          >
            {/* Site Header */}
            <View style={styles.siteHeader}>
              <View style={styles.siteInfoCol}>
                <View style={styles.companyRow}>
                  <Ionicons name="business" size={16} color={theme.primary} />
                  <Text style={[styles.siteCompanyName, { color: theme.textPrimary }]}>
                    {site.companyName}
                  </Text>
                </View>
                <Text style={[styles.siteAddress, { color: theme.textSecondary }]}>
                  {site.locationName}
                </Text>
                <Text style={[styles.siteFloor, { color: theme.primary }]}>
                  {site.deliveryFloor}
                </Text>
              </View>

              <View style={[styles.mealsCountBadge, { backgroundColor: theme.surfaceHighlight }]}>
                <Text style={[styles.mealsCountText, { color: theme.textPrimary }]}>
                  {site.totalMeals} Meals
                </Text>
              </View>
            </View>

            {/* Batch Status & Action Button */}
            <View style={[styles.statusActionRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
              <View style={styles.statusPillCol}>
                <Text style={[styles.statusLabel, { color: theme.textSecondary }]}>BATCH STATUS:</Text>
                <Text
                  style={[
                    styles.currentStatusText,
                    {
                      color: isDelivered
                        ? theme.success
                        : isOutForDelivery
                        ? theme.primary
                        : theme.goldWarning,
                    },
                  ]}
                >
                  {isDelivered
                    ? '✔ Dropped at Pantry'
                    : isOutForDelivery
                    ? '🚚 Out for Delivery'
                    : '🍳 Kitchen Prepping'}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleToggleBatchStatus(site.id, site.status)}
                style={[
                  styles.batchActionBtn,
                  {
                    backgroundColor: isOutForDelivery
                      ? theme.success
                      : theme.primary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.batchActionBtnText,
                    { color: isOutForDelivery ? '#FFFFFF' : theme.textInverse },
                  ]}
                >
                  {isOutForDelivery
                    ? 'Mark Dropped (12:00 PM)'
                    : 'Mark: Out for Delivery'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Expandable Manifest Accordion */}
            <TouchableOpacity
              onPress={() => toggleSiteExpand(site.id)}
              style={styles.expandToggle}
            >
              <Text style={[styles.expandToggleText, { color: theme.primary }]}>
                {isExpanded ? 'Hide Recipient Manifest' : `View Recipients (${site.recipients.length})`}
              </Text>
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.primary}
              />
            </TouchableOpacity>

            {isExpanded && (
              <View style={styles.recipientsList}>
                {site.recipients.map((rec, idx) => (
                  <View
                    key={idx}
                    style={[styles.recipientRow, { borderTopColor: theme.surfaceBorder }]}
                  >
                    <View style={styles.recipientInfo}>
                      <Text style={[styles.recName, { color: theme.textPrimary }]}>
                        {rec.clientName} ({rec.orderNumber})
                      </Text>
                      <Text style={[styles.recMeals, { color: theme.textSecondary }]}>
                        {rec.mealsSummary}
                      </Text>
                      {rec.allergyNotes ? (
                        <Text style={[styles.recAllergy, { color: theme.goldWarning }]}>
                          Alert: {rec.allergyNotes}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}

      <View style={styles.footerSpacing} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  dateSegment: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
  },
  dateTabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dateTabText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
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
    alignItems: 'flex-start',
  },
  headerTitleCol: {
    flex: 1,
    paddingRight: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 2,
  },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  printBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  prepList: {
    gap: 8,
  },
  emptyText: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  prepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  prepLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  prepQuantity: {
    fontSize: 16,
    fontWeight: '800',
    minWidth: 36,
  },
  prepTitleCol: {
    flex: 1,
  },
  prepDishName: {
    fontSize: 13,
    fontWeight: '700',
  },
  prepCategory: {
    fontSize: 11,
    marginTop: 1,
  },
  allergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  allergyBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 6,
    marginLeft: 4,
  },
  siteCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  siteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  siteInfoCol: {
    flex: 1,
    paddingRight: 10,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  siteCompanyName: {
    fontSize: 15,
    fontWeight: '800',
  },
  siteAddress: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  siteFloor: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  mealsCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  mealsCountText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusPillCol: {
    gap: 2,
  },
  statusLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  currentStatusText: {
    fontSize: 13,
    fontWeight: '800',
  },
  batchActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  batchActionBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  expandToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  expandToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  recipientsList: {
    gap: 6,
    marginTop: 4,
  },
  recipientRow: {
    paddingTop: 8,
    borderTopWidth: 1,
  },
  recipientInfo: {
    gap: 2,
  },
  recName: {
    fontSize: 12,
    fontWeight: '700',
  },
  recMeals: {
    fontSize: 11,
  },
  recAllergy: {
    fontSize: 10,
    fontWeight: '700',
  },
  footerSpacing: {
    height: 40,
  },
});
