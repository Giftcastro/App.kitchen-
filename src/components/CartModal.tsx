import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CartItem, DeliveryDateOption } from '../types';
import { colors } from '../theme';

interface CartModalProps {
  visible: boolean;
  items: CartItem[];
  selectedDateOption?: DeliveryDateOption;
  userLocation?: string;
  totalZarFormatted: string;
  onClose: () => void;
  onUpdateQuantity: (itemId: string, newQty: number) => void;
  onRemoveItem: (itemId: string) => void;
  onClearDateCart: (dateString: string) => void;
}

export const CartModal: React.FC<CartModalProps> = ({
  visible,
  items,
  selectedDateOption,
  userLocation,
  totalZarFormatted,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearDateCart,
}) => {
  if (!visible) return null;

  const dateLabel = selectedDateOption
    ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName} ${selectedDateOption.year}`
    : 'Selected Delivery Date';

  const handleCheckoutPress = () => {
    Alert.alert(
      'Order Confirmed (Batch Schedule)',
      `Your batch meal order for ${dateLabel} at 12:00 PM delivery to ${userLocation || 'Intellect Design Sandhurst'} has been scheduled. Payment gateway (PayFast) integration is prepared.`,
      [{ text: 'Great!', onPress: onClose }]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Handle */}
          <View style={styles.handleBar} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitles}>
              <Text style={styles.title}>Review Batch Order</Text>
              <Text style={styles.subtitle}>{dateLabel}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Location & Delivery Window Pill */}
          <View style={styles.metaCard}>
            <View style={styles.metaRow}>
              <Ionicons name="location-sharp" size={16} color={colors.primary} />
              <Text style={styles.metaText} numberOfLines={1}>
                {userLocation || 'Intellect Design • Sandhurst Building 1'}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.metaRow}>
              <Ionicons name="time" size={16} color={colors.goldWarning} />
              <Text style={styles.metaText}>Corporate Delivery Slot: 12:00 PM Sharp</Text>
            </View>
          </View>

          {/* Items List */}
          {items.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="basket-outline" size={48} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>Your cart for this date is empty</Text>
              <Text style={styles.emptySubtitle}>
                Add meals from the advance menu to schedule your delivery.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.itemsList} showsVerticalScrollIndicator={false}>
              {items.map((cartItem) => (
                <View key={cartItem.id} style={styles.itemRow}>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>{cartItem.menuItem.name}</Text>
                    <Text style={styles.itemPrice}>
                      R {cartItem.unitPrice.toFixed(2)} each • Total R {cartItem.totalPrice.toFixed(2)}
                    </Text>
                    {cartItem.allergyNotes ? (
                      <View style={styles.notesBadge}>
                        <Ionicons name="warning-outline" size={12} color={colors.goldWarning} />
                        <Text style={styles.notesText}>{cartItem.allergyNotes}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Quantity Stepper */}
                  <View style={styles.qtyControls}>
                    <TouchableOpacity
                      onPress={() => onUpdateQuantity(cartItem.id, cartItem.quantity - 1)}
                      style={styles.qtyBtn}
                    >
                      <Ionicons
                        name={cartItem.quantity === 1 ? 'trash-outline' : 'remove'}
                        size={16}
                        color={cartItem.quantity === 1 ? colors.error : '#FFFFFF'}
                      />
                    </TouchableOpacity>
                    <Text style={styles.qtyNum}>{cartItem.quantity}</Text>
                    <TouchableOpacity
                      onPress={() => onUpdateQuantity(cartItem.id, cartItem.quantity + 1)}
                      style={styles.qtyBtn}
                    >
                      <Ionicons name="add" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              {/* Clear active date cart */}
              {selectedDateOption && (
                <TouchableOpacity
                  onPress={() => onClearDateCart(selectedDateOption.dateString)}
                  style={styles.clearBtn}
                >
                  <Ionicons name="trash-bin-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.clearBtnText}>Clear items for this date</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          )}

          {/* Footer Checkout */}
          {items.length > 0 && (
            <View style={styles.footer}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total Due (ZAR)</Text>
                <Text style={styles.summaryValue}>{totalZarFormatted}</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleCheckoutPress}
                style={styles.checkoutBtn}
              >
                <Text style={styles.checkoutBtnText}>
                  Confirm & Schedule (12:00 PM Delivery)
                </Text>
                <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: colors.surfaceBorderLight,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderLight,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitles: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 14,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.surfaceBorder,
  },
  itemsList: {
    maxHeight: 260,
    marginVertical: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 8,
  },
  itemInfo: {
    flex: 1,
    paddingRight: 10,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  itemPrice: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  notesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldWarningSurface,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  notesText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.goldWarning,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceHighlight,
    borderWidth: 1,
    borderColor: colors.surfaceBorderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyNum: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
    minWidth: 16,
    textAlign: 'center',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4,
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  footer: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    paddingTop: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.primary,
  },
  checkoutBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  checkoutBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
