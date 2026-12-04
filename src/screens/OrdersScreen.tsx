import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  RefreshControl,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import { useCart } from '../context/CartContext';
import { OrderHistoryItem, CartItem } from '../types';
import { TaxInvoiceModal } from '../components/TaxInvoiceModal';
import { generateWeekdayOptions } from '../utils/sastTime';
import { getCategoryHeroImage } from '../data/mockData';
import { RemoteImage } from '../components/RemoteImage';
import { OrderRatingCard } from '../components/OrderRatingCard';
import { REORDER_BLOCK_LABEL, ReorderLine, resolveReorder } from '../utils/reorder';
import {
  splitCustomerOrders,
  customerViewStatus,
  customerStatusStage,
  todaySAST,
} from '../utils/customerOrders';
import { describeOptions } from '../utils/menuOptions';
import { useMenuOptions } from '../context/MenuOptionsContext';
import { useCycleMenu } from '../context/CycleMenuContext';
import { chefsChoiceCategories, chefsChoiceCategoryIdForOrderLine } from '../utils/chefsChoice';

interface OrdersScreenProps {
  onNavigateToMenu?: () => void;
  /**
   * An order to open, from a tapped Kitchen Message or notification. With only a date,
   * every order for that day is opened. focusKey changes on each tap so the same order
   * can be opened again.
   */
  focus?: { orderId?: string; deliveryDate?: string; focusKey: number } | null;
}

const STAGES: [string, string][] = [
  ['Order Received', 'Confirmed and entered into central kitchen schedule.'],
  ['Kitchen Preparing', 'Being prepared fresh on morning of delivery.'],
  ['Out for Delivery', 'En route in thermal temperature-locked crates.'],
  ['Delivered', 'Arrived at your designated company drop-off floor.'],
];

export const OrdersScreen: React.FC<OrdersScreenProps> = ({ onNavigateToMenu, focus }) => {
  const { theme } = useTheme();
  const { orderHistory, submitOrderRating, addItem, categories, menuItems, refreshOrders } = useCart();
  const { placements, dishes: cycleDishes, getWeekIdForDate } = useCycleMenu();

  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());
  const [selectedInvoice, setSelectedInvoice] = useState<OrderHistoryItem | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Resolve the category hero image for any order line item
  const resolveItemCategoryImage = (item?: CartItem): string => {
    if (!item?.menuItem) {
      return getCategoryHeroImage();
    }
    const { categoryId, categoryName, name } = item.menuItem;
    // Chef's Choice lines come back from the database under the shared parent category, whose
    // picture is the old generic one; show the dish's own slot picture instead.
    if (item.menuItem.menuType === 'chefs_choice') {
      const deliveryDate = item.targetDeliveryDate;
      const slotId = chefsChoiceCategoryIdForOrderLine(
        { cycleDishId: item.menuItem.cycleDishId, name, deliveryDate },
        deliveryDate ? getWeekIdForDate(deliveryDate) : null,
        placements,
        cycleDishes
      );
      const slot = slotId ? chefsChoiceCategories(categories, true).find((c) => c.id === slotId) : undefined;
      if (slot?.heroImage) return slot.heroImage;
    }
    const matchedCat = categories.find(
      (c) =>
        c.id === categoryId ||
        (categoryName && c.name.toLowerCase() === categoryName.toLowerCase())
    );
    if (matchedCat?.heroImage) {
      return matchedCat.heroImage;
    }
    return getCategoryHeroImage(categoryId, categoryName, name);
  };

  // Resolve unique category images across all items in an order
  const resolveOrderCategoryImages = (order: OrderHistoryItem): string[] => {
    if (!order.items || order.items.length === 0) {
      return [getCategoryHeroImage()];
    }
    const seen = new Set<string>();
    const urls: string[] = [];
    for (const item of order.items) {
      const url = resolveItemCategoryImage(item);
      if (!seen.has(url)) {
        seen.add(url);
        urls.push(url);
      }
    }
    return urls.length > 0 ? urls : [getCategoryHeroImage()];
  };

  // History holds delivered orders only; everything not yet delivered is Active.
  // Cancelled and unpaid orders are never shown. See splitCustomerOrders.
  const today = todaySAST();
  const { activeOrders, pastOrders } = useMemo(
    () => splitCustomerOrders(orderHistory, today),
    [orderHistory, today]
  );

  // Open the order a message or notification is about: pick its tab, expand it, scroll to it.
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const cardY = useRef<Record<string, number>>({});
  const [highlightIds, setHighlightIds] = useState<Set<string>>(new Set());
  const handledFocusKey = useRef<number | null>(null);
  const pendingScrollId = useRef<string | null>(null);

  useEffect(() => {
    if (!focus || handledFocusKey.current === focus.focusKey) return;
    const all = [...activeOrders, ...pastOrders];
    const byId = focus.orderId ? all.find((o) => o.id === focus.orderId) : undefined;
    const targets = byId ? [byId] : all.filter((o) => focus.deliveryDate && o.targetDeliveryDate === focus.deliveryDate);
    if (targets.length === 0) return; // Orders may still be loading; try again when they arrive.
    handledFocusKey.current = focus.focusKey;
    const ids = targets.map((o) => o.id);
    setActiveTab(activeOrders.some((o) => o.id === ids[0]) ? 'active' : 'history');
    setExpandedOrders((prev) => new Set([...prev, ...ids]));
    setHighlightIds(new Set(ids));
    pendingScrollId.current = ids[0];
    const y = cardY.current[ids[0]];
    if (y !== undefined) setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }), 60);
  }, [focus, activeOrders, pastOrders]);

  const onOrderCardLayout = (id: string, y: number) => {
    cardY.current[id] = y;
    if (pendingScrollId.current === id) {
      pendingScrollId.current = null;
      setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }), 60);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedOrders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const onRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshOrders();
    } finally {
      setIsRefreshing(false);
    }
  };

  const { catalog: optionsCatalog } = useMenuOptions();

  /** Adds reorderable lines to the basket for the next open delivery day. Others are skipped. */
  const reorderLines = (resolved: ReorderLine[]) => {
    const ready = resolved.filter((r): r is Extract<ReorderLine, { ok: true }> => r.ok);
    if (ready.length === 0) return; // Disabled buttons do nothing.

    const weekdays = generateWeekdayOptions(undefined, 14);
    const nextAvailableOption = weekdays.find((d) => d.isAvailable && !d.isLocked);
    if (!nextAvailableOption) return;

    ready.forEach((r) => {
      addItem(
        r.menuItem,
        r.line.quantity,
        r.line.allergyNotes,
        nextAvailableOption.dateString,
        r.line.size || 'standard',
        r.addOns,
        r.options
      );
    });

    const skipped = resolved.length - ready.length;
    const dropped = Array.from(new Set(ready.flatMap((r) => r.droppedAddOns)));
    const notes = [
      skipped > 0 ? `${skipped} item(s) could not be added: they are Chef's Choice, sold out, no longer on the menu, or their choices have changed.` : '',
      dropped.length > 0 ? `No longer offered, so left off: ${dropped.join(', ')}.` : '',
      "Prices are today's menu prices.",
    ].filter(Boolean);

    Alert.alert(
      'Added to Basket ✓',
      `${ready.reduce((sum, r) => sum + r.line.quantity, 0)} meal(s) added for ${nextAvailableOption.fullFormattedDate}.\n\n${notes.join('\n')}`,
      [
        ...(onNavigateToMenu ? [{ text: 'Go to Menu', onPress: onNavigateToMenu }] : []),
        { text: 'OK' },
      ]
    );
  };

  const currentList = activeTab === 'active' ? activeOrders : pastOrders;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* Top Header Bar */}
      <View style={[styles.headerBar, { borderBottomColor: theme.surfaceBorder }]}>
        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Your Orders</Text>
      </View>

      {/* Segmented Switcher (Active Orders vs Order History) */}
      <View style={styles.tabContainer}>
        <View style={[styles.switcherWrapper, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActiveTab('active')}
            style={[
              styles.tabBtn,
              activeTab === 'active' && [styles.tabBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'active' ? theme.textInverse : theme.textSecondary },
              ]}
            >
              Active Orders ({activeOrders.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActiveTab('history')}
            style={[
              styles.tabBtn,
              activeTab === 'history' && [styles.tabBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'history' ? theme.textInverse : theme.textSecondary },
              ]}
            >
              Order History ({pastOrders.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Orders List */}
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {currentList.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIconCircle, { backgroundColor: theme.chipBg }]}>
              <Ionicons
                name={activeTab === 'active' ? 'receipt-outline' : 'time-outline'}
                size={38}
                color={theme.textMuted}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              {activeTab === 'active' ? 'No Active Orders' : 'No Order History Yet'}
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              {activeTab === 'active'
                ? "You don't have any meals in preparation. Browse today's gourmet selection to order!"
                : 'Completed corporate deliveries will appear here with tax invoices and chef rating tools.'}
            </Text>
            {activeTab === 'active' && onNavigateToMenu && (
              <TouchableOpacity
                onPress={onNavigateToMenu}
                style={[styles.menuButton, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.menuButtonText, { color: theme.textInverse }]}>Browse Menu</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          currentList.map((order) => {
            const isExpanded = expandedOrders.has(order.id);
            const primaryDishName = order.items[0]?.menuItem?.name || 'Gourmet Selection';
            const totalMealCount = order.items.reduce((s, i) => s + i.quantity, 0);
            const categoryImages = resolveOrderCategoryImages(order);

            // What the customer sees: never "delivered" before the delivery day.
            const viewStatus = customerViewStatus(order, today);
            const stageIndex = customerStatusStage(viewStatus);

            return (
              <View
                key={order.id}
                testID={`order-card-${order.id}`}
                onLayout={(e) => onOrderCardLayout(order.id, e.nativeEvent.layout.y)}
                style={[
                  styles.orderCard,
                  highlightIds.has(order.id)
                    ? { backgroundColor: theme.surface, borderColor: theme.primary, borderWidth: 2 }
                    : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                ]}
              >
                {/* Clickable Header Accordion Row */}
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => toggleExpand(order.id)}
                  style={styles.cardHeaderRow}
                >
                  {/* Food Category Image Tile (fitted within the small grid square) */}
                  <View style={[styles.iconTile, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                    {categoryImages.length === 1 ? (
                      <RemoteImage uri={categoryImages[0]} size="thumb" style={styles.iconTileSingleImage} />
                    ) : (
                      <View style={styles.iconTileGrid}>
                        {categoryImages.slice(0, 4).map((imgUri, idx) => (
                          <RemoteImage
                            key={`${order.id}-cat-${idx}`}
                            uri={imgUri}
                            size="thumb"
                            style={[
                              styles.iconTileGridCell,
                              categoryImages.length === 2 && { height: '100%' },
                            ]}
                          />
                        ))}
                      </View>
                    )}
                  </View>

                  <View style={styles.headerTextCol}>
                    <Text style={[styles.dishName, { color: theme.textPrimary }]} numberOfLines={1}>
                      {totalMealCount > 1 ? `${totalMealCount}x ${primaryDishName}` : primaryDishName}
                    </Text>
                    <Text style={[styles.orderMetaText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {order.deliveryDateFormatted}
                    </Text>
                    <Text
                      style={[styles.orderMetaText, { color: theme.textMuted }]}
                      numberOfLines={1}
                      ellipsizeMode="middle"
                    >
                      #{order.orderNumber.replace('ORD-', '')}
                    </Text>
                  </View>

                  <View style={styles.rightHeaderCol}>
                    <Text style={[styles.orderPrice, { color: theme.primary }]} numberOfLines={1}>
                      R{order.totalPaid.toFixed(2)}
                    </Text>
                    <View style={styles.expandPill}>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={theme.textMuted}
                      />
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Expanded Drop-down Accordion Details */}
                {isExpanded && (
                  <View style={styles.expandedContent}>
                    <View style={[styles.cardDivider, { backgroundColor: theme.surfaceBorder }]} />

                    {/* Delivery Progress Stages */}
                    <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>
                      DELIVERY PROGRESS
                    </Text>
                    <View style={styles.stagesList}>
                      {STAGES.map(([stageTitle, stageDesc], idx) => {
                        const stepNumber = idx + 1;
                        const isDone = stageIndex >= stepNumber;
                        const isCurrent = stageIndex === stepNumber;

                        return (
                          <View key={stageTitle} style={styles.stageRow}>
                            <View style={styles.stageIndicatorCol}>
                              <View
                                style={[
                                  styles.stageCircle,
                                  isDone
                                    ? [styles.stageCircleDone, { backgroundColor: theme.primary }]
                                    : [styles.stageCirclePending, { borderColor: theme.surfaceBorder }],
                                ]}
                              >
                                {isDone ? (
                                  <Ionicons name="checkmark" size={12} color={theme.textInverse} />
                                ) : (
                                  <View style={[styles.pendingDot, { backgroundColor: theme.textMuted }]} />
                                )}
                              </View>
                              {idx < STAGES.length - 1 && (
                                <View
                                  style={[
                                    styles.stageLine,
                                    { backgroundColor: isDone ? theme.primary : theme.surfaceBorder },
                                  ]}
                                />
                              )}
                            </View>

                            <View style={styles.stageDetailsCol}>
                              <Text
                                style={[
                                  styles.stageTitle,
                                  { color: isCurrent ? theme.primary : theme.textPrimary },
                                  isCurrent && { fontWeight: '700' },
                                ]}
                              >
                                {stageTitle}
                              </Text>
                              <Text style={[styles.stageDesc, { color: theme.textSecondary }]}>
                                {stageDesc}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    {/* Delivery Drop-off Details */}
                    <View style={[styles.detailsBox, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                      <View style={styles.detailRow}>
                        <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Drop-off Time</Text>
                        <Text style={[styles.detailValue, { color: theme.textPrimary }]}>Lunchtime delivery</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Drop-off Point</Text>
                        <Text style={[styles.detailValue, { color: theme.textPrimary }]}>{order.deliveryFloor}</Text>
                      </View>
                      <View style={styles.detailRow}>
                        <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Location</Text>
                        <Text style={[styles.detailValue, { color: theme.textPrimary }]}>{order.companyLocation}</Text>
                      </View>
                      {!!order.deliveryAddress && (
                        <View style={styles.detailRow}>
                          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Address</Text>
                          <Text style={[styles.detailValue, { color: theme.textPrimary }]}>{order.deliveryAddress}</Text>
                        </View>
                      )}
                    </View>

                    {/* Line Items List */}
                    <Text style={[styles.sectionCaption, { color: theme.textSecondary, marginTop: 14 }]}>
                      MEAL BREAKDOWN
                    </Text>
                    {order.items.map((line, idx) => {
                      const lineCategoryImg = resolveItemCategoryImage(line);
                      const lineReorder = resolveReorder([line], menuItems, categories, optionsCatalog)[0];
                      return (
                        <View key={line.id || idx} style={styles.itemLineRow}>
                          <View style={[styles.itemLineThumbWrap, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                            <RemoteImage uri={lineCategoryImg} size="thumb" style={styles.itemLineThumb} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.itemLineTitle, { color: theme.textPrimary }]}>
                              {line.quantity}x {line.menuItem.name}
                              {line.size === 'large' ? ' (Large)' : ''}
                            </Text>
                            {line.selectedOptions && line.selectedOptions.length > 0 && (
                              <Text style={[styles.itemLineAddOns, { color: theme.textMuted }]}>
                                {describeOptions(line.selectedOptions)}
                              </Text>
                            )}
                            {line.selectedAddOns && line.selectedAddOns.length > 0 && (
                              <Text style={[styles.itemLineAddOns, { color: theme.textMuted }]}>
                                + {line.selectedAddOns.map((a) => a.name).join(', ')}
                              </Text>
                            )}
                            {line.allergyNotes ? (
                              <Text style={[styles.itemAllergyAlert, { color: theme.error }]}>
                                ⚠️ Notes: {line.allergyNotes}
                              </Text>
                            ) : null}
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 4 }}>
                            <Text style={[styles.itemLinePrice, { color: theme.textPrimary }]}>
                              R{line.totalPrice.toFixed(2)}
                            </Text>
                            {activeTab === 'history' &&
                              (lineReorder.ok ? (
                                <TouchableOpacity
                                  onPress={() => reorderLines([lineReorder])}
                                  activeOpacity={0.8}
                                  style={[styles.lineReorderBtn, { borderColor: theme.primary }]}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Reorder ${line.menuItem.name}`}
                                >
                                  <Ionicons name="repeat" size={11} color={theme.primary} />
                                  <Text style={[styles.lineReorderText, { color: theme.primary }]}>Reorder</Text>
                                </TouchableOpacity>
                              ) : (
                                <View
                                  style={[styles.lineReorderBtn, { borderColor: theme.surfaceBorder, opacity: 0.6 }]}
                                  accessibilityRole="button"
                                  accessibilityState={{ disabled: true }}
                                  accessibilityLabel={`Reorder ${line.menuItem.name}: ${REORDER_BLOCK_LABEL[lineReorder.reason]}`}
                                >
                                  <Ionicons name="lock-closed-outline" size={10} color={theme.textMuted} />
                                  <Text style={[styles.lineReorderText, { color: theme.textMuted }]}>
                                    {REORDER_BLOCK_LABEL[lineReorder.reason]}
                                  </Text>
                                </View>
                              ))}
                          </View>
                        </View>
                      );
                    })}

                    {/* Action Section: Rating + Vertical Buttons (Reorder first, Tax Invoice below) */}
                    <View style={[styles.cardActionsColumn, { borderTopColor: theme.surfaceBorder }]}>
                      {/* Rating Stars Row (for Order History) */}
                      {activeTab === 'history' && (
                        <OrderRatingCard
                          order={order}
                          onSubmit={(stars, comment) => submitOrderRating(order.id, stars, comment)}
                        />
                      )}

                      {/* 1. Reorder Button (First / Top button in Order History — Disabled for Chef's Choice Rotation Orders) */}
                      {activeTab === 'history' && (() => {
                        const resolved = resolveReorder(order.items, menuItems, categories, optionsCatalog);
                        const readyCount = resolved.filter((r) => r.ok).length;
                        if (readyCount === 0) {
                          const allChefs = resolved.length > 0 && resolved.every((r) => !r.ok && r.reason === 'chefs_choice');
                          return (
                            <View
                              style={[
                                styles.verticalActionBtn,
                                { borderColor: theme.surfaceBorder, backgroundColor: theme.background, opacity: 0.7 },
                              ]}
                              accessibilityRole="button"
                              accessibilityState={{ disabled: true }}
                            >
                              <Ionicons name="lock-closed-outline" size={15} color={theme.textMuted} />
                              <Text style={[styles.verticalActionBtnText, { color: theme.textMuted }]}>
                                {allChefs ? "Chef's Choice (Fixed Day — No Reorder)" : 'Nothing in this order can be reordered'}
                              </Text>
                            </View>
                          );
                        }
                        return (
                          <TouchableOpacity
                            onPress={() => reorderLines(resolved)}
                            activeOpacity={0.8}
                            style={[styles.verticalActionBtn, { borderColor: theme.surfaceBorder, backgroundColor: theme.chipBg }]}
                          >
                            <Ionicons name="repeat" size={16} color={theme.textPrimary} />
                            <Text style={[styles.verticalActionBtnText, { color: theme.textPrimary }]}>
                              {readyCount === resolved.length ? 'Reorder' : `Reorder available items (${readyCount} of ${resolved.length})`}
                            </Text>
                          </TouchableOpacity>
                        );
                      })()}

                      {/* 2. Tax Invoice Button (Directly below Reorder) */}
                      <TouchableOpacity
                        onPress={() => setSelectedInvoice(order)}
                        activeOpacity={0.8}
                        style={[
                          styles.verticalActionBtn,
                          { borderColor: theme.primary, backgroundColor: theme.primaryMuted },
                        ]}
                      >
                        <Ionicons name="document-text-outline" size={16} color={theme.primary} />
                        <Text style={[styles.verticalActionBtnText, { color: theme.primary }]}>
                          Tax Invoice
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Tax Invoice Full Modal */}
      {selectedInvoice && (
        <TaxInvoiceModal
          visible={!!selectedInvoice}
          order={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: typography.heading,
  },
  tabContainer: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  switcherWrapper: {
    flexDirection: 'row',
    borderRadius: 24,
    borderWidth: 1,
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {},
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
    paddingTop: 6,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: typography.heading,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    maxWidth: 280,
  },
  menuButton: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  menuButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  orderCard: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconTileSingleImage: {
    width: '100%',
    height: '100%',
  },
  iconTileGrid: {
    width: '100%',
    height: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  iconTileGridCell: {
    width: '50%',
    height: '50%',
  },
  dishName: {
    fontSize: 15,
    fontWeight: '700',
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
    marginLeft: 10,
    marginRight: 8,
  },
  orderMetaText: {
    fontSize: 11,
    marginTop: 2,
  },
  rightHeaderCol: {
    flexShrink: 0,
    alignItems: 'flex-end',
    maxWidth: '42%',
  },
  orderPrice: {
    fontSize: 14,
    fontWeight: '700',
  },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },

  expandedContent: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  cardDivider: {
    height: 1,
    marginBottom: 12,
  },
  sectionCaption: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  stagesList: {
    marginBottom: 12,
  },
  stageRow: {
    flexDirection: 'row',
  },
  stageIndicatorCol: {
    alignItems: 'center',
    width: 22,
  },
  stageCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCircleDone: {},
  stageCirclePending: {
    borderWidth: 1.5,
  },
  pendingDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  stageLine: {
    width: 2,
    height: 24,
  },
  stageDetailsCol: {
    flex: 1,
    marginLeft: 10,
    paddingBottom: 10,
  },
  stageTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  stageDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 1,
  },
  detailsBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    fontSize: 11,
  },
  detailValue: {
    fontSize: 11,
    fontWeight: '600',
  },
  itemLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: 10,
  },
  itemLineThumbWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  itemLineThumb: {
    width: '100%',
    height: '100%',
  },
  itemLineTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  itemLineAddOns: {
    fontSize: 10,
    marginTop: 1,
  },
  itemAllergyAlert: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  itemLinePrice: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardActionsColumn: {
    flexDirection: 'column',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.2)',
  },
  verticalActionBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  lineReorderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 3,
    maxWidth: 150,
  },
  lineReorderText: {
    fontSize: 10,
    fontWeight: '700',
  },
  verticalActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
