import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { DeliveryProgressTracker } from '../components/DeliveryProgressTracker';
import { OrderHistoryItem } from '../types';

interface DeliveryTrackerScreenProps {
  onNavigateToMenu: () => void;
  onNavigateToHistory: () => void;
}

export const DeliveryTrackerScreen: React.FC<DeliveryTrackerScreenProps> = ({
  onNavigateToMenu,
  onNavigateToHistory,
}) => {
  const { theme } = useTheme();
  const { currentUser } = useAuth();
  const { activeTrackerOrder, advanceTrackerStage, orderHistory } = useCart();

  // If no active tracker order exists, pick the first order or fallback
  const order: OrderHistoryItem | null = activeTrackerOrder || orderHistory[0] || null;

  // Track the stage (1, 2, 3, 4)
  const currentStage = order ? order.stage : 2;

  const handleSimulateNextStage = async () => {
    if (!order) return;
    const nextStage = ((currentStage % 4) + 1) as 1 | 2 | 3 | 4;
    await advanceTrackerStage(order.id, nextStage);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* 1. Header Bar */}
      <View style={[styles.headerBar, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Today's Delivery Status</Text>
          <View style={styles.badgeRow}>
            <View style={[styles.todayBadge, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}>
              <Ionicons name="time" size={12} color={theme.primary} />
              <Text style={[styles.todayBadgeText, { color: theme.primary }]}>Scheduled: Today, 12:00 PM SAST</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={onNavigateToHistory}
          style={[styles.historyBtn, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <Ionicons name="list-outline" size={18} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {order ? (
          <>
            {/* Order Reference Card */}
            <View style={[styles.refCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.refRow}>
                <View>
                  <Text style={[styles.refLabel, { color: theme.textSecondary }]}>ORDER IDENTIFIER</Text>
                  <Text style={[styles.refNumber, { color: theme.textPrimary }]}>
                    {order.orderNumber}
                  </Text>
                </View>
                <View style={styles.refRight}>
                  <Text style={[styles.refTotal, { color: theme.primary }]}>
                    R {order.totalPaid.toFixed(2)}
                  </Text>
                  <Text style={[styles.refPaidBadge, { color: theme.success }]}>
                    ✔ ITN Verified
                  </Text>
                </View>
              </View>
            </View>

            {/* 2. 4-Stage Progress Tracker */}
            <DeliveryProgressTracker
              currentStage={currentStage}
              deliveryDateFormatted={order.deliveryDateFormatted}
            />

            {/* Live Dispatch Stage Simulator Pill */}
            <View style={[styles.simulatorBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
              <View style={styles.simulatorLeft}>
                <Ionicons name="flash" size={16} color={theme.primary} />
                <View>
                  <Text style={[styles.simulatorTitle, { color: theme.textPrimary }]}>
                    Live Dispatch Simulator
                  </Text>
                  <Text style={[styles.simulatorSub, { color: theme.textSecondary }]}>
                    Current: Stage {currentStage} of 4
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleSimulateNextStage}
                style={[styles.advanceBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.advanceBtnText}>Advance Stage →</Text>
              </TouchableOpacity>
            </View>

            {/* 3. Delivery Point Details Card */}
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.cardHeaderRow}>
                <Ionicons name="business" size={18} color={theme.primary} />
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  DESIGNATED DROP-OFF POINT
                </Text>
              </View>

              <View style={[styles.locationDetailBox, { backgroundColor: theme.surfaceHighlight }]}>
                <Ionicons name="location-sharp" size={16} color={theme.primary} />
                <View style={styles.locationTextContainer}>
                  <Text style={[styles.companyText, { color: theme.textPrimary }]}>
                    {currentUser?.companyName || 'Intellect Design Arena'}
                  </Text>
                  <Text style={[styles.addressText, { color: theme.textSecondary }]}>
                    {currentUser?.buildingName || '11 Alice Lane, Sandhurst, Building 1'}
                  </Text>
                  <Text style={[styles.floorText, { color: theme.primary }]}>
                    {order.deliveryFloor || 'Floor 3 (Reception Pantry)'}
                  </Text>
                </View>
              </View>

              <View style={styles.timeRow}>
                <Ionicons name="alarm-outline" size={16} color={theme.goldWarning} />
                <Text style={[styles.timeText, { color: theme.textSecondary }]}>
                  Standard Batch Drop: <Text style={[styles.boldText, { color: theme.textPrimary }]}>12:00 PM Prompt</Text>
                </Text>
              </View>

              <View style={[styles.driverNoteBox, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}>
                <Ionicons name="information-circle" size={16} color={theme.primary} />
                <Text style={[styles.driverNoteText, { color: theme.textPrimary }]}>
                  Driver Note: Meals are labeled with your name and placed in the designated floor pantry cooler.
                </Text>
              </View>
            </View>

            {/* 4. Batch Meal Items Card */}
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.cardHeaderRow}>
                <Ionicons name="restaurant" size={18} color={theme.primary} />
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  YOUR SCHEDULED MEALS ({order.items.reduce((s, i) => s + i.quantity, 0)})
                </Text>
              </View>

              <View style={styles.itemsList}>
                {order.items.map((item) => (
                  <View
                    key={item.id}
                    style={[styles.itemCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}
                  >
                    <View style={styles.itemCardLeft}>
                      <Text style={[styles.itemName, { color: theme.textPrimary }]}>
                        {item.menuItem.name}
                      </Text>
                      <Text style={[styles.itemMeta, { color: theme.textSecondary }]}>
                        Quantity: x{item.quantity} • Unit: R {item.unitPrice.toFixed(2)}
                      </Text>
                      {item.allergyNotes ? (
                        <View style={[styles.allergyTag, { backgroundColor: theme.goldWarningSurface }]}>
                          <Ionicons name="alert-circle" size={12} color={theme.goldWarning} />
                          <Text style={[styles.allergyTagText, { color: theme.goldWarning }]}>
                            Special Alert: {item.allergyNotes}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.itemPrice, { color: theme.primary }]}>
                      R {item.totalPrice.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* 6. Support & Operational Notice */}
            <View style={[styles.noticeCard, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}>
              <Ionicons name="help-buoy-outline" size={18} color={theme.textSecondary} />
              <Text style={[styles.noticeText, { color: theme.textSecondary }]}>
                Our delivery driver arrives at 12:00 PM weekdays. If your package is missing from the pantry after 12:15 PM, please report it via the History screen or contact <Text style={[styles.linkText, { color: theme.primary }]}>support@yourkitchenco.co.za</Text>.
              </Text>
            </View>

            {/* 5. Real-time Live Sync Indicator */}
            <View style={styles.realtimeFooter}>
              <View style={[styles.pulseDot, { backgroundColor: theme.success }]} />
              <Text style={[styles.realtimeText, { color: theme.textMuted }]}>
                ⚡ Status updates live via KitchenCo Kitchen Dispatch System
              </Text>
            </View>
          </>
        ) : (
          <View style={[styles.emptyContainer, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Ionicons name="fast-food-outline" size={48} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No Deliveries Scheduled for Today</Text>
            <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
              Browse our 14-weekday advance menu to schedule your next corporate lunch.
            </Text>
            <TouchableOpacity
              onPress={onNavigateToMenu}
              style={[styles.browseMenuBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.browseMenuBtnText}>Browse Menu</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.footerSpacing} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  todayBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 0.5,
  },
  todayBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  refCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    marginBottom: 4,
  },
  refRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  refLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  refNumber: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  refRight: {
    alignItems: 'flex-end',
  },
  refTotal: {
    fontSize: 16,
    fontWeight: '800',
  },
  refPaidBadge: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  simulatorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    marginVertical: 6,
  },
  simulatorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  simulatorTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  simulatorSub: {
    fontSize: 11,
  },
  advanceBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  advanceBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginVertical: 8,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  locationDetailBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
  },
  locationTextContainer: {
    flex: 1,
  },
  companyText: {
    fontSize: 14,
    fontWeight: '800',
  },
  addressText: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  floorText: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeText: {
    fontSize: 13,
  },
  boldText: {
    fontWeight: '700',
  },
  driverNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 0.5,
  },
  driverNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  itemsList: {
    gap: 8,
  },
  itemCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  itemCardLeft: {
    flex: 1,
    paddingRight: 8,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  allergyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  allergyTagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: '800',
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginVertical: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  linkText: {
    fontWeight: '700',
  },
  realtimeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginVertical: 12,
  },
  pulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  realtimeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  emptyContainer: {
    borderRadius: 20,
    padding: 30,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 40,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  browseMenuBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  browseMenuBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerSpacing: {
    height: 40,
  },
});
