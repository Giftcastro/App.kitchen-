import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { OrderStatus } from '../../types';

type DateWindowTab = 'today' | 'tomorrow' | 'day_after';

export const DailyDispatchTab: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { getAggregatedPrepSheet, getBatchSiteGroups, updateBatchStatus } = useCart();

  const [dateTab, setDateTab] = useState<DateWindowTab>('today');
  const [expandedSites, setExpandedSites] = useState<Record<string, boolean>>({
    site_intellect_fl3: true,
  });
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);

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

  const handlePrintConfirm = () => {
    setIsPrintModalOpen(false);
    Alert.alert(
      'Print Job Sent',
      `Thermal kitchen prep manifest for ${targetDateString} (${totalMealsCount} meals) has been queued to the Chef Dispatch Thermal Printer.`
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

      {/* 2. Top Aggregated Summary Banner */}
      <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.summaryTopRow}>
          <View>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>AGGREGATE DISPATCH SHEET</Text>
            <Text style={[styles.summaryDate, { color: theme.textPrimary }]}>
              {targetDateString} • 12:00 PM SAST Drop
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setIsPrintModalOpen(true)}
            style={[styles.printBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
          >
            <Ionicons name="print" size={16} color={isDark ? '#000000' : '#FFFFFF'} />
            <Text style={[styles.printBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>Print Sheet</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryMetricsRow}>
          <View style={[styles.metricItem, { backgroundColor: theme.surfaceHighlight }]}>
            <Text style={[styles.metricNumber, { color: theme.primary }]}>{totalMealsCount}</Text>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Total Meals</Text>
          </View>

          <View style={[styles.metricItem, { backgroundColor: theme.surfaceHighlight }]}>
            <Text style={[styles.metricNumber, { color: theme.textPrimary }]}>{prepItems.length}</Text>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Unique Dishes</Text>
          </View>

          <View style={[styles.metricItem, { backgroundColor: theme.surfaceHighlight }]}>
            <Text style={[styles.metricNumber, { color: theme.textPrimary }]}>{siteGroups.length}</Text>
            <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Building Drops</Text>
          </View>
        </View>
      </View>

      {/* 3. Aggregated Kitchen Prep Quantities */}
      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
        HEAD CHEF AGGREGATED PRODUCTION QUANTITIES
      </Text>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        {prepItems.map((item, idx) => (
          <View key={item.dishId || idx}>
            {idx > 0 && <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />}
            <View style={styles.prepItemRow}>
              <View style={styles.prepItemLeft}>
                <Text style={[styles.prepItemName, { color: theme.textPrimary }]}>
                  {item.dishName}
                </Text>
                <Text style={[styles.prepItemCategory, { color: theme.textSecondary }]}>
                  {item.categoryName}
                </Text>
                {item.allergyNotesSummary && item.allergyNotesSummary.length > 0 && (
                  <View style={styles.allergiesBox}>
                    {item.allergyNotesSummary.map((note, nIdx) => (
                      <View key={nIdx} style={[styles.allergyTag, { backgroundColor: theme.goldWarningSurface }]}>
                        <Ionicons name="alert-circle" size={11} color={theme.goldWarning} />
                        <Text style={[styles.allergyText, { color: theme.goldWarning }]}>
                          Flag: {note}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={[styles.qtyBadge, { backgroundColor: theme.primaryMuted }]}>
                <Text style={[styles.qtyText, { color: theme.primary }]}>
                  {item.totalQuantity} Portions
                </Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      {/* 4. Batch Dispatch by Corporate Site */}
      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
        BATCH LOGISTICS BY CORPORATE PANTRY LOCATION
      </Text>

      <View style={styles.sitesList}>
        {siteGroups.map((site) => {
          const isExpanded = !!expandedSites[site.id];
          const isDelivered = site.status === 'delivered';
          const isOut = site.status === 'out_for_delivery';

          return (
            <View
              key={site.id}
              style={[styles.siteCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => toggleSiteExpand(site.id)}
                style={styles.siteHeader}
              >
                <View style={styles.siteHeaderLeft}>
                  <Ionicons name="business" size={18} color={theme.primary} />
                  <View>
                    <Text style={[styles.siteName, { color: theme.textPrimary }]}>
                      {site.companyName}
                    </Text>
                    <Text style={[styles.siteFloor, { color: theme.textSecondary }]}>
                      {site.deliveryFloor} • {site.totalMeals} Meals ({site.recipients.length} orders)
                    </Text>
                  </View>
                </View>

                <Ionicons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>

              {/* Status Action Row */}
              <View style={[styles.siteStatusRow, { backgroundColor: theme.surfaceHighlight }]}>
                <View style={styles.statusPillWrapper}>
                  <Text style={[styles.statusLabel, { color: theme.textSecondary }]}>Current Stage:</Text>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: isDelivered
                          ? theme.successSurface
                          : isOut
                          ? theme.goldWarningSurface
                          : theme.primaryMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        {
                          color: isDelivered
                            ? theme.success
                            : isOut
                            ? theme.goldWarning
                            : theme.primary,
                        },
                      ]}
                    >
                      {site.status.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => handleToggleBatchStatus(site.id, site.status)}
                  style={[styles.advanceStatusBtn, { backgroundColor: theme.primary }]}
                >
                  <Text style={styles.advanceStatusBtnText}>
                    {isOut ? 'Mark Delivered ✔' : 'Set Out for Delivery →'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Collapsible Order Manifest */}
              {isExpanded && (
                <View style={styles.manifestBox}>
                  <Text style={[styles.manifestHeading, { color: theme.textSecondary }]}>
                    LABELED RECIPIENT MANIFEST:
                  </Text>
                  {site.recipients.map((rec, rIdx) => (
                    <View key={rIdx} style={styles.recipientRow}>
                      <View style={styles.recLeft}>
                        <Text style={[styles.recName, { color: theme.textPrimary }]}>
                          {rec.clientName} ({rec.clientEmail})
                        </Text>
                        <Text style={[styles.recDish, { color: theme.textSecondary }]}>
                          • {rec.mealsSummary}
                        </Text>
                        {rec.allergyNotes && (
                          <Text style={[styles.recAllergy, { color: theme.goldWarning }]}>
                            Note: {rec.allergyNotes}
                          </Text>
                        )}
                      </View>
                      <Text style={[styles.recOrderRef, { color: theme.textMuted }]}>
                        {rec.orderNumber}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* ========================================================================= */}
      {/* MODAL: PRINT PREVIEW SHEET                                                */}
      {/* ========================================================================= */}
      <Modal visible={isPrintModalOpen} transparent animationType="slide" onRequestClose={() => setIsPrintModalOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                  Kitchen Prep Production Sheet
                </Text>
                <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
                  Thermal Print Manifest • {targetDateString} (12:00 PM SAST)
                </Text>
              </View>
              <TouchableOpacity onPress={() => setIsPrintModalOpen(false)}>
                <Ionicons name="close" size={20} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
              <View style={[styles.printSheetPaper, { backgroundColor: '#FFFFFF', borderColor: '#CCCCCC' }]}>
                <Text style={styles.printHeader}>KITCHEN CO. — DAILY PRODUCTION BATCH</Text>
                <Text style={styles.printMeta}>Date: {targetDateString} | Window: 12:00 PM SAST Drop</Text>
                <Text style={styles.printMeta}>Total Meals: {totalMealsCount} | Total Sites: {siteGroups.length}</Text>
                <View style={styles.printDivider} />

                <Text style={styles.printSectionTitle}>AGGREGATED CHEF PREP COUNTS:</Text>
                {prepItems.map((item, idx) => (
                  <View key={item.dishId || idx} style={styles.printItemRow}>
                    <Text style={styles.printItemName}>• {item.dishName}</Text>
                    <Text style={styles.printItemQty}>x{item.totalQuantity}</Text>
                  </View>
                ))}

                <View style={styles.printDivider} />
                <Text style={styles.printSectionTitle}>BUILDING PANTRY MANIFEST:</Text>
                {siteGroups.map((site) => (
                  <View key={site.id} style={styles.printSiteBlock}>
                    <Text style={styles.printSiteTitle}>
                      {site.companyName} — {site.deliveryFloor} ({site.totalMeals} meals)
                    </Text>
                    {site.recipients.map((r, i) => (
                      <Text key={i} style={styles.printRecipientLine}>
                        - [{r.orderNumber}] {r.clientName}: {r.mealsSummary}
                        {r.allergyNotes ? ` (NOTE: ${r.allergyNotes})` : ''}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handlePrintConfirm}
                style={[styles.confirmPrintBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
              >
                <Ionicons name="print" size={16} color={isDark ? '#000000' : '#FFFFFF'} />
                <Text style={[styles.confirmPrintBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                  Confirm & Send to Kitchen Printer
                </Text>
              </TouchableOpacity>
            </ScrollView>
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
  dateSegment: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  dateTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTabText: {
    fontSize: 11,
    fontWeight: '600',
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  summaryDate: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  printBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  summaryMetricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricItem: {
    flex: 1,
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  metricNumber: {
    fontSize: 18,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginHorizontal: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  prepItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  prepItemLeft: {
    flex: 1,
    paddingRight: 10,
  },
  prepItemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  prepItemCategory: {
    fontSize: 11,
    marginTop: 1,
  },
  allergiesBox: {
    marginTop: 6,
    gap: 4,
  },
  allergyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  allergyText: {
    fontSize: 10,
    fontWeight: '700',
  },
  qtyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  qtyText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sitesList: {
    gap: 12,
  },
  siteCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  siteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  siteHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  siteName: {
    fontSize: 14,
    fontWeight: '800',
  },
  siteFloor: {
    fontSize: 12,
    marginTop: 2,
  },
  siteStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusPillWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusLabel: {
    fontSize: 11,
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  advanceStatusBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  advanceStatusBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  manifestBox: {
    padding: 14,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  manifestHeading: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  recipientRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 4,
  },
  recLeft: {
    flex: 1,
  },
  recName: {
    fontSize: 12,
    fontWeight: '700',
  },
  recDish: {
    fontSize: 11,
    marginTop: 1,
  },
  recAllergy: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  recOrderRef: {
    fontSize: 10,
  },
  footerSpacing: {
    height: 30,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    maxHeight: '85%',
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalScroll: {
    paddingBottom: 10,
  },
  printSheetPaper: {
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  printHeader: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  printMeta: {
    color: '#444444',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
  },
  printDivider: {
    height: 1,
    backgroundColor: '#CCCCCC',
    marginVertical: 8,
  },
  printSectionTitle: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 4,
  },
  printItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  printItemName: {
    color: '#222222',
    fontSize: 11,
    fontWeight: '600',
  },
  printItemQty: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '800',
  },
  printSiteBlock: {
    marginVertical: 4,
  },
  printSiteTitle: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '700',
  },
  printRecipientLine: {
    color: '#444444',
    fontSize: 10,
    marginLeft: 6,
  },
  confirmPrintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
  },
  confirmPrintBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
