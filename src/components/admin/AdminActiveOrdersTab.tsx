import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { OrderHistoryItem, OrderStatus } from '../../types';
import {
  KitchenExports,
  KitchenExportType,
  AdminActiveOrderRow,
  buildPrepSummary,
  buildFlatMealRecords,
} from '../../services/kitchenExports';
import {
  updateOrderStatusInDb,
  updateBatchOrderStatusesInDb,
} from '../../services/supabaseDataService';

const ALL_COMPANIES = 'All Companies';
const ALL_DATES = 'All Dates';

export const AdminActiveOrdersTab: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { orderHistory, corporateAccounts } = useCart();

  // Local state for orders (to allow instant status updates and simulation)
  const [localOrders, setLocalOrders] = useState<OrderHistoryItem[]>(orderHistory);

  useEffect(() => {
    setLocalOrders(orderHistory);
  }, [orderHistory]);

  // Active filters
  const [selectedCompany, setSelectedCompany] = useState<string>(ALL_COMPANIES);
  const [selectedDate, setSelectedDate] = useState<string>(ALL_DATES);
  const [isPrepViewActive, setIsPrepViewActive] = useState<boolean>(false);

  // Modals
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isCompanyFilterModalOpen, setIsCompanyFilterModalOpen] = useState<boolean>(false);
  const [isDateFilterModalOpen, setIsDateFilterModalOpen] = useState<boolean>(false);

  // Confirmation Modal state for single order delivery
  const [pendingDeliveryOrder, setPendingDeliveryOrder] = useState<AdminActiveOrderRow | null>(null);
  const [isConfirmDeliveryOpen, setIsConfirmDeliveryOpen] = useState<boolean>(false);

  // Confirmation Modal state for bulk delivery
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState<boolean>(false);

  // Build row items with real customer and company details resolved
  const rows: AdminActiveOrderRow[] = useMemo(() => {
    return localOrders.map((o) => {
      const company =
        o.companyName ||
        corporateAccounts.find((c) => o.companyLocation?.includes(c.companyName))?.companyName ||
        corporateAccounts[0]?.companyName ||
        'Corporate Partner';

      const customerName = o.customerName
        ? `${o.customerName}${o.customerEmail ? ` (${o.customerEmail})` : ''}`
        : 'Corporate Customer';

      return {
        order: o,
        companyName: company,
        locationName: o.companyLocation || 'Corporate Campus',
        customerName,
        deliveryDateLabel: o.deliveryDateFormatted || o.targetDeliveryDate,
      };
    });
  }, [localOrders, corporateAccounts]);

  // Company filter options
  const companyOptions = useMemo(() => {
    return [ALL_COMPANIES, ...corporateAccounts.map((c) => c.companyName)];
  }, [corporateAccounts]);

  // Date filter options (unique dates with orders)
  const dateOptions = useMemo(() => {
    const dates = [...new Set(rows.map((r) => r.deliveryDateLabel))].filter(Boolean);
    return [ALL_DATES, ...dates];
  }, [rows]);

  // Filtered orders
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      const matchCompany =
        selectedCompany === ALL_COMPANIES || r.companyName === selectedCompany;
      const matchDate =
        selectedDate === ALL_DATES || r.deliveryDateLabel === selectedDate;
      return matchCompany && matchDate;
    });
  }, [rows, selectedCompany, selectedDate]);

  // Active unfulfilled orders count
  const activeUnfulfilledCount = useMemo(() => {
    return filteredRows.filter((r) => r.order.status !== 'delivered' && r.order.status !== 'cancelled').length;
  }, [filteredRows]);

  // Prep summary & flat meal records (with sticker numbers and allergy flags)
  const prepSummary = useMemo(() => {
    return buildPrepSummary(filteredRows);
  }, [filteredRows]);

  const flatMealRecords = useMemo(() => {
    return buildFlatMealRecords(filteredRows);
  }, [filteredRows]);

  const allergyRecords = useMemo(() => {
    return flatMealRecords.filter((m) => m.isAllergy);
  }, [flatMealRecords]);

  // Map orderId -> assigned sticker label(s) for quick order card display
  const stickerMapByOrderId = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of flatMealRecords) {
      if (!map.has(m.order.id)) {
        map.set(m.order.id, m.sticker);
      }
    }
    return map;
  }, [flatMealRecords]);

  // Handle single order delivery
  const handleMarkDeliveredPress = (row: AdminActiveOrderRow) => {
    setPendingDeliveryOrder(row);
    setIsConfirmDeliveryOpen(true);
  };

  const handleConfirmSingleDelivery = async () => {
    if (!pendingDeliveryOrder) return;
    const targetId = pendingDeliveryOrder.order.id;

    setLocalOrders((prev) =>
      prev.map((o) => (o.id === targetId ? { ...o, status: 'delivered' as OrderStatus, stage: 4 } : o))
    );

    setIsConfirmDeliveryOpen(false);
    await updateOrderStatusInDb(targetId, 'delivered', 4);
    Alert.alert(
      'Delivery Confirmed ✓',
      `Order #${pendingDeliveryOrder.order.orderNumber} for ${pendingDeliveryOrder.customerName} has been marked as Delivered.\n\nNotification sent to client: "Your meal has arrived at ${pendingDeliveryOrder.order.deliveryFloor || 'reception'}! Enjoy your lunch."`,
      [{ text: 'OK' }]
    );
    setPendingDeliveryOrder(null);
  };

  // Handle bulk delivery
  const handleConfirmBulkDelivery = async () => {
    const targetLabel = selectedCompany !== ALL_COMPANIES ? selectedCompany : 'all filtered companies';
    const targetDateLabel = selectedDate !== ALL_DATES ? `on ${selectedDate}` : '';

    const idsArray = filteredRows.map((r) => r.order.id);
    const idsToDeliver = new Set(idsArray);

    setLocalOrders((prev) =>
      prev.map((o) => (idsToDeliver.has(o.id) ? { ...o, status: 'delivered' as OrderStatus, stage: 4 } : o))
    );

    setIsBulkConfirmOpen(false);
    await updateBatchOrderStatusesInDb(idsArray, 'delivered', 4);
    Alert.alert(
      'Batch Deliveries Dispatched ✓',
      `All ${filteredRows.length} order(s) for ${targetLabel} ${targetDateLabel} have been marked as Delivered.\n\nAutomated delivery notices sent to ${filteredRows.length} clients via push notification & email.`,
      [{ text: 'OK' }]
    );
  };

  // Document exports (batch or single order)
  const handleExport = async (type: KitchenExportType, targetRows?: AdminActiveOrderRow[]) => {
    setIsExportModalOpen(false);
    const exportRows = targetRows || filteredRows;
    if (exportRows.length === 0) {
      Alert.alert('No Orders', 'There are no active orders matching the current filters to export.');
      return;
    }

    const exporter = new KitchenExports(exportRows, selectedCompany, selectedDate);
    try {
      if (type === 'production_pdf') {
        await exporter.productionSheetPdf();
      } else if (type === 'production_excel' || type === 'workbook_excel') {
        await exporter.dailyKitchenWorkbookExcel();
      } else if (type === 'delivery_pdf') {
        await exporter.deliveryNotesPdf();
      } else if (type === 'delivery_report_pdf') {
        await exporter.deliveryReportPdf();
      } else if (type === 'stickers_pdf') {
        await exporter.mealStickersPdf();
      } else if (type === 'individual_delivery_pdf') {
        await exporter.individualDeliveryNotesPdf();
      } else if (type === 'invoices_pdf') {
        await exporter.invoicesPdf();
      }

      Alert.alert(
        'Export Ready 📄',
        `Document generated successfully for ${exportRows.length} order(s) (${selectedCompany} · ${selectedDate}). File downloaded or shared.`,
        [{ text: 'OK' }]
      );
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Could not generate document.');
    }
  };

  // Status badge styling helper
  const getStatusBadge = (status: OrderStatus) => {
    if (status === 'delivered') {
      return { label: 'Delivered', bg: 'rgba(67, 160, 71, 0.15)', text: '#43A047', icon: 'checkmark-circle' };
    }
    if (status === 'out_for_delivery') {
      return { label: 'Out for Delivery', bg: 'rgba(251, 140, 0, 0.15)', text: '#FB8C00', icon: 'bicycle' };
    }
    return { label: 'Preparing (Kitchen)', bg: 'rgba(30, 136, 229, 0.15)', text: '#1E88E5', icon: 'restaurant' };
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* 1. Filter Chips Row */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setIsCompanyFilterModalOpen(true)}
          style={[styles.filterChip, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <Ionicons name="business" size={13} color={theme.brandGold} />
          <Text style={[styles.filterChipText, { color: theme.textPrimary }]} numberOfLines={1}>
            {selectedCompany}
          </Text>
          <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setIsDateFilterModalOpen(true)}
          style={[styles.filterChip, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <Ionicons name="calendar" size={13} color={theme.brandGold} />
          <Text style={[styles.filterChipText, { color: theme.textPrimary }]} numberOfLines={1}>
            {selectedDate}
          </Text>
          <Ionicons name="chevron-down" size={12} color={theme.textMuted} />
        </TouchableOpacity>
      </View>

      {/* 2. Controls Row: [ Orders | Prep Summary ] + Export Button */}
      <View style={styles.controlsRow}>
        <View style={[styles.segmentTrack, { backgroundColor: theme.chipBg }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setIsPrepViewActive(false)}
            style={[
              styles.segmentBtn,
              !isPrepViewActive && [styles.segmentBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: !isPrepViewActive ? theme.textInverse : theme.textSecondary },
              ]}
            >
              Orders ({filteredRows.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setIsPrepViewActive(true)}
            style={[
              styles.segmentBtn,
              isPrepViewActive && [styles.segmentBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                { color: isPrepViewActive ? theme.textInverse : theme.textSecondary },
              ]}
            >
              Prep Summary ({prepSummary.length})
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setIsExportModalOpen(true)}
          style={[styles.exportBtn, { backgroundColor: theme.brandGold }]}
        >
          <Ionicons name="download-outline" size={15} color={theme.onBrandGold} />
          <Text style={[styles.exportBtnText, { color: theme.onBrandGold }]}>Export</Text>
        </TouchableOpacity>
      </View>

      {/* 3. Bulk Action Banner: Mark Filtered as Delivered */}
      {!isPrepViewActive && activeUnfulfilledCount > 0 && (
        <View style={styles.bulkBannerContainer}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setIsBulkConfirmOpen(true)}
            style={[styles.bulkDeliveryBtn, { backgroundColor: '#059669' }]}
          >
            <Ionicons name="checkmark-done-circle" size={17} color="#FFFFFF" />
            <Text style={styles.bulkDeliveryText}>
              Mark {selectedCompany !== ALL_COMPANIES ? selectedCompany : 'Filtered'} as Delivered ({activeUnfulfilledCount})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 4. Active Content: Orders List or Prep Summary */}
      {isPrepViewActive ? (
        /* Prep Summary View */
        <FlatList
          data={prepSummary}
          keyExtractor={(item) => item.dishName}
          contentContainerStyle={styles.listContainer}
          ListHeaderComponent={
            <View style={{ gap: 10, marginBottom: 4 }}>
              <View style={styles.prepStatsBar}>
                <Text style={[styles.prepHeaderNote, { color: theme.textSecondary, marginBottom: 0 }]}>
                  1. COOK — What to Cook (Meals: {flatMealRecords.length} · Allergies: {allergyRecords.length})
                </Text>
              </View>
              {allergyRecords.length > 0 && (
                <View style={styles.allergyCookFirstBanner}>
                  <View style={styles.allergyBannerHeader}>
                    <Text style={styles.allergyBannerTitle}>
                      !! ALLERGIES - COOK FIRST, SEAL &amp; LABEL SEPARATELY
                    </Text>
                  </View>
                  <View style={styles.allergyBannerBody}>
                    {allergyRecords.map((a, idx) => (
                      <View key={`${a.order.id}-${idx}`} style={styles.allergyBannerRow}>
                        <Text style={styles.allergyBannerDish}>1x {a.meal}</Text>
                        <Text style={styles.allergyBannerMeta}>
                          {a.notes} — {a.recipientName} ({a.company})
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="restaurant-outline" size={40} color={theme.textMuted} />
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                No dishes scheduled for these filters.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.prepCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={[styles.qtyBadge, { backgroundColor: theme.primary }]}>
                <Text style={[styles.qtyBadgeText, { color: theme.textInverse }]}>{item.totalQuantity}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.prepCategoryText, { color: theme.brandGold }]}>
                  {item.categoryName.toUpperCase()}
                </Text>
                <Text style={[styles.prepDishName, { color: theme.textPrimary }]}>{item.dishName}</Text>
                {item.specialNotes.length > 0 && (
                  <View style={{ marginTop: 4, gap: 2 }}>
                    {item.specialNotes.map((n, i) => (
                      <Text key={i} style={styles.prepSpecialNoteText}>
                        • {n.isAllergy ? 'ALLERGY: ' : ''}{n.note} — {n.recipientName} ({n.companyName})
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}
        />
      ) : (
        /* Orders List View */
        <FlatList
          data={filteredRows}
          keyExtractor={(item) => item.order.id}
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="document-text-outline" size={40} color={theme.textMuted} />
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                No active orders found matching the selected filters.
              </Text>
            </View>
          }
          renderItem={({ item: row }) => {
            const isDelivered = row.order.status === 'delivered';
            const badge = getStatusBadge(row.order.status);

            return (
              <View style={[styles.orderCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                {/* Header: Company, Location, and Status Badge */}
                <View style={styles.orderCardHeader}>
                  <View style={styles.orderHeaderLeft}>
                    <Text style={[styles.orderCompanyName, { color: theme.textPrimary }]}>
                      {row.companyName}
                    </Text>
                    <Text style={[styles.orderLocationText, { color: theme.textSecondary }]}>
                      {row.order.deliveryFloor || row.locationName}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {stickerMapByOrderId.get(row.order.id) && (
                      <View style={[styles.stickerBadge, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                        <Text style={[styles.stickerBadgeText, { color: theme.textPrimary }]}>
                          Sticker {stickerMapByOrderId.get(row.order.id)}
                        </Text>
                      </View>
                    )}
                    <View style={[styles.statusChip, { backgroundColor: badge.bg }]}>
                      <Ionicons name={badge.icon as any} size={11} color={badge.text} />
                      <Text style={[styles.statusChipText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                  </View>
                </View>

                {/* Customer & Order Metadata */}
                <View style={styles.metaRow}>
                  <Text style={[styles.customerText, { color: theme.textPrimary }]}>
                    👤 {row.customerName}
                  </Text>
                  <Text style={[styles.orderMetaText, { color: theme.textMuted }]}>
                    Order #{row.order.orderNumber}
                  </Text>
                </View>

                <View style={styles.dateSlotRow}>
                  <Text style={[styles.dateSlotText, { color: theme.brandGold }]}>
                    📅 {row.deliveryDateLabel} • 12:00 PM Sharp
                  </Text>
                  <Text style={[styles.priceText, { color: theme.primary }]}>
                    R {row.order.totalPaid.toFixed(2)}
                  </Text>
                </View>

                {/* Items List */}
                <View style={styles.itemsWrapper}>
                  {row.order.items.map((item) => (
                    <View key={item.id} style={styles.itemLine}>
                      <Text style={[styles.itemLineText, { color: theme.textPrimary }]}>
                        • {item.quantity}x {item.menuItem.name}
                      </Text>
                      {item.allergyNotes ? (
                        <View style={styles.allergyTag}>
                          <Text style={styles.allergyTagText}>⚠️ Allergy / Note: {item.allergyNotes}</Text>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>

                {/* Quick Document Actions + Manual Status Action Row */}
                <View style={styles.actionRow}>
                  <View style={styles.orderDocRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleExport('individual_delivery_pdf', [row])}
                      style={[styles.singleDocBtn, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}
                    >
                      <Ionicons name="document-text-outline" size={13} color={theme.textPrimary} />
                      <Text style={[styles.singleDocBtnText, { color: theme.textPrimary }]}>Delivery Slip PDF</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleExport('invoices_pdf', [row])}
                      style={[styles.singleDocBtn, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}
                    >
                      <Ionicons name="receipt-outline" size={13} color={theme.textPrimary} />
                      <Text style={[styles.singleDocBtnText, { color: theme.textPrimary }]}>Invoice PDF</Text>
                    </TouchableOpacity>
                  </View>

                  {isDelivered ? (
                    <View style={[styles.deliveredPill, { backgroundColor: 'rgba(67, 160, 71, 0.12)' }]}>
                      <Ionicons name="checkmark-circle" size={15} color="#43A047" />
                      <Text style={styles.deliveredPillText}>✓ Delivered (Client Notified)</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleMarkDeliveredPress(row)}
                      style={[styles.markDeliveredBtn, { backgroundColor: '#059669' }]}
                    >
                      <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.markDeliveredBtnText}>Mark Delivered</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      {/* --- Single Order Confirmation Modal --- */}
      <Modal visible={isConfirmDeliveryOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.modalIconWrap, { backgroundColor: 'rgba(5, 150, 105, 0.15)' }]}>
              <Ionicons name="bicycle" size={28} color="#059669" />
            </View>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Confirm Meal Delivery
            </Text>
            <Text style={[styles.modalMessage, { color: theme.textSecondary }]}>
              Are you sure the meals have been delivered to{' '}
              <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                {pendingDeliveryOrder?.customerName}
              </Text>{' '}
              (Order #{pendingDeliveryOrder?.order.orderNumber}) at{' '}
              <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                {pendingDeliveryOrder?.companyName} • {pendingDeliveryOrder?.order.deliveryFloor || 'drop-off pantry'}
              </Text>
              ?
            </Text>
            <Text style={[styles.modalSubMessage, { color: theme.textMuted }]}>
              This will update the customer&apos;s tracker to &quot;Delivered&quot; and send an automated delivery confirmation.
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsConfirmDeliveryOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={[styles.modalCancelText, { color: theme.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmSingleDelivery}
                style={[styles.modalConfirmBtn, { backgroundColor: '#059669' }]}
              >
                <Text style={styles.modalConfirmText}>Yes, Mark Delivered</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Bulk Orders Confirmation Modal --- */}
      <Modal visible={isBulkConfirmOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.modalIconWrap, { backgroundColor: 'rgba(5, 150, 105, 0.15)' }]}>
              <Ionicons name="checkmark-done-circle" size={32} color="#059669" />
            </View>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              Confirm Bulk Batch Delivery
            </Text>
            <Text style={[styles.modalMessage, { color: theme.textSecondary }]}>
              Are you sure the meals are delivered to all{' '}
              <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                {activeUnfulfilledCount} client orders
              </Text>{' '}
              for{' '}
              <Text style={{ fontWeight: '700', color: theme.brandGold }}>
                {selectedCompany !== ALL_COMPANIES ? selectedCompany : 'all filtered accounts'}
              </Text>{' '}
              {selectedDate !== ALL_DATES ? `on ${selectedDate}` : ''}?
            </Text>
            <Text style={[styles.modalSubMessage, { color: theme.textMuted }]}>
              This will notify each customer that their drop-off is ready at the pantry.
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setIsBulkConfirmOpen(false)}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={[styles.modalCancelText, { color: theme.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmBulkDelivery}
                style={[styles.modalConfirmBtn, { backgroundColor: '#059669' }]}
              >
                <Text style={styles.modalConfirmText}>Yes, Mark All Delivered</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- YKC Kitchen & Dispatch Export Modal --- */}
      <Modal visible={isExportModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.exportModalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <View style={styles.exportModalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                YKC Kitchen &amp; Dispatch Exports
              </Text>
              <Text style={[styles.exportSubtitle, { color: theme.textSecondary }]}>
                {flatMealRecords.length} meals ({filteredRows.length} orders) · {selectedCompany} · {selectedDate}
              </Text>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={styles.exportOptionsList}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('workbook_excel')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>📊</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    YKC Daily Kitchen Workbook (.xlsx)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    5 sheets: FILTER - ALL MEALS, 1. COOK, 2. PACK, 3. DELIVERY NOTE, 4. DELIVERY REPORT
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('production_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>👨‍🍳</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    1 &amp; 2. Production &amp; Packing Sheet (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    1. COOK (allergies first + totals) &amp; 2. PACK per-company crate checklists
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('delivery_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>🚚</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    3. Company Delivery Notes (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    Driver &amp; client sign-off sheet per company with dish summary &amp; allergy count
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('delivery_report_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>📋</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    4. Delivery Report by Sticker (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    One line per meal sticker (1 of N) in exact sticker sequence for reception check-off
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('stickers_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>🏷️</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    5. Meal Container Stickers — 3×7 A4 (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    21 stickers/page with recipient, dish, !! ALLERGY !! banner, EAT BY date &amp; 1 of N
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('individual_delivery_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>✂️</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    Individual Order Delivery Slips — 2/Page (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    2 per A4 page with cut line, Sticker X of N, item check-off &amp; recipient signature
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleExport('invoices_pdf')}
                style={[styles.exportOptionRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <Text style={styles.exportOptionIcon}>🧾</Text>
                <View style={styles.exportOptionInfo}>
                  <Text style={[styles.exportOptionTitle, { color: theme.textPrimary }]}>
                    Consolidated Tax Invoices (PDF)
                  </Text>
                  <Text style={[styles.exportOptionDesc, { color: theme.textSecondary }]}>
                    Official YKC tax invoices with PAID stamp, Billed/Delivered To &amp; line items
                  </Text>
                </View>
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity
              onPress={() => setIsExportModalOpen(false)}
              style={[styles.closeExportBtn, { borderColor: theme.surfaceBorder }]}
            >
              <Text style={[styles.closeExportText, { color: theme.textSecondary }]}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* --- Filter Pickers --- */}
      {/* Company Picker Modal */}
      <Modal visible={isCompanyFilterModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.pickerModalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary, marginBottom: 12 }]}>
              Filter by Corporate Account
            </Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {companyOptions.map((comp) => (
                <TouchableOpacity
                  key={comp}
                  onPress={() => {
                    setSelectedCompany(comp);
                    setIsCompanyFilterModalOpen(false);
                  }}
                  style={[
                    styles.pickerOptionRow,
                    selectedCompany === comp && { backgroundColor: theme.chipBg },
                  ]}
                >
                  <Text style={[styles.pickerOptionText, { color: selectedCompany === comp ? theme.primary : theme.textPrimary }]}>
                    {comp}
                  </Text>
                  {selectedCompany === comp && <Ionicons name="checkmark" size={16} color={theme.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={() => setIsCompanyFilterModalOpen(false)} style={styles.pickerCloseBtn}>
              <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Date Picker Modal */}
      <Modal visible={isDateFilterModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 60 : 95}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.68)' : 'rgba(15,23,42,0.45)' },
            ]}
          />
          <View style={[styles.pickerModalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary, marginBottom: 12 }]}>
              Filter by Delivery Date
            </Text>
            <ScrollView style={{ maxHeight: 300 }}>
              {dateOptions.map((date) => (
                <TouchableOpacity
                  key={date}
                  onPress={() => {
                    setSelectedDate(date);
                    setIsDateFilterModalOpen(false);
                  }}
                  style={[
                    styles.pickerOptionRow,
                    selectedDate === date && { backgroundColor: theme.chipBg },
                  ]}
                >
                  <Text style={[styles.pickerOptionText, { color: selectedDate === date ? theme.primary : theme.textPrimary }]}>
                    {date}
                  </Text>
                  {selectedDate === date && <Ionicons name="checkmark" size={16} color={theme.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={() => setIsDateFilterModalOpen(false)} style={styles.pickerCloseBtn}>
              <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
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
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  segmentTrack: {
    flex: 1,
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
  segmentText: {
    fontSize: 12,
    fontWeight: '700',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  bulkBannerContainer: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  bulkDeliveryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: 21,
  },
  bulkDeliveryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 12,
  },
  prepStatsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prepHeaderNote: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  allergyCookFirstBanner: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#C62828',
    backgroundColor: '#FDECEC',
  },
  allergyBannerHeader: {
    backgroundColor: '#C62828',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  allergyBannerTitle: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  allergyBannerBody: {
    padding: 10,
    gap: 6,
  },
  allergyBannerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  allergyBannerDish: {
    color: '#111111',
    fontSize: 12,
    fontWeight: '800',
  },
  allergyBannerMeta: {
    color: '#C62828',
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  prepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 14,
  },
  qtyBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBadgeText: {
    fontSize: 16,
    fontWeight: '800',
  },
  prepCategoryText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  prepDishName: {
    fontSize: 14,
    fontWeight: '700',
  },
  prepSpecialNoteText: {
    fontSize: 11,
    color: '#C62828',
    fontWeight: '600',
  },
  orderCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderHeaderLeft: {
    flex: 1,
    gap: 2,
  },
  orderCompanyName: {
    fontSize: 15,
    fontWeight: '800',
  },
  orderLocationText: {
    fontSize: 12,
  },
  stickerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  stickerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  customerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  orderMetaText: {
    fontSize: 11,
  },
  dateSlotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  dateSlotText: {
    fontSize: 12,
    fontWeight: '700',
  },
  priceText: {
    fontSize: 14,
    fontWeight: '800',
  },
  itemsWrapper: {
    gap: 4,
    paddingVertical: 4,
  },
  itemLine: {
    gap: 2,
  },
  itemLineText: {
    fontSize: 13,
  },
  allergyTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#FDECEC',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 2,
    borderWidth: 1,
    borderColor: '#C62828',
  },
  allergyTagText: {
    color: '#C62828',
    fontSize: 10,
    fontWeight: '800',
  },
  actionRow: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.12)',
    gap: 8,
  },
  orderDocRow: {
    flexDirection: 'row',
    gap: 8,
  },
  singleDocBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
  },
  singleDocBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deliveredPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 18,
  },
  deliveredPillText: {
    color: '#43A047',
    fontSize: 12,
    fontWeight: '800',
  },
  markDeliveredBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 19,
  },
  markDeliveredBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  modalSubMessage: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1.3,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  exportModalCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  exportModalHeader: {
    gap: 4,
    alignItems: 'center',
  },
  exportSubtitle: {
    fontSize: 12,
  },
  exportOptionsList: {
    gap: 10,
  },
  exportOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  exportOptionIcon: {
    fontSize: 22,
  },
  exportOptionInfo: {
    flex: 1,
    gap: 2,
  },
  exportOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  exportOptionDesc: {
    fontSize: 11,
  },
  closeExportBtn: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  closeExportText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pickerModalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  pickerOptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  pickerOptionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  pickerCloseBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 8,
  },
});
