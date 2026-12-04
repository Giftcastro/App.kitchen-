import React, { useState, useMemo } from 'react';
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
import { typography } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useDeliveryCalendar } from '../hooks/useDeliveryCalendar';
import { floatingBarStyles } from '../components/FloatingCartBar';
import { PayFastModal } from '../components/PayFastModal';
import { OrderConfirmationModal } from '../components/OrderConfirmationModal';
import { TaxInvoiceModal } from '../components/TaxInvoiceModal';
import { DeliveryPointPickerModal } from '../components/DeliveryPointPickerModal';
import { customerSite, hasDeliveryChoice, siteDefaultDropoff, siteLabel } from '../utils/deliverySites';
import { OrderHistoryItem, CartItem } from '../types';
import { useMenuOptions } from '../context/MenuOptionsContext';
import { cartLineOptionProblem, describeOptions } from '../utils/menuOptions';
import { isFullyCovered } from '../utils/checkoutOutcome';
import { minutesUntilCutoff } from '../utils/sastTime';
import { getSouthAfricanHoliday } from '../data/holidays';

interface CheckoutScreenProps {
  onNavigateToMenu: () => void;
  onNavigateToProfile: () => void;
  onNavigateToTracker?: () => void;
}

export const CheckoutScreen: React.FC<CheckoutScreenProps> = ({
  onNavigateToMenu,
  onNavigateToProfile,
  onNavigateToTracker,
}) => {
  const { theme, isDark } = useTheme();
  const { currentUser, updateDeliveryPoint } = useAuth();
  const {
    cartItems,
    corporateAccounts,
    activeDateCartItems,
    updateQuantity,
    removeItem,
    clearCartForDate,
    getCartTotals,
    completePaidCheckout,
  } = useCart();
  const { deliveryDates, selectedDate, selectedDateOption, isOrderable } = useDeliveryCalendar();

  const formatIsoDateLabel = (isoDate: string): string => {
    const matched = deliveryDates.find((opt) => opt.dateString === isoDate);
    if (matched) return matched.fullFormattedDate;
    const parts = isoDate.split('-');
    if (parts.length === 3) {
      const dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (!isNaN(dt.getTime())) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${days[dt.getDay()]}, ${dt.getDate()} ${months[dt.getMonth()]} ${dt.getFullYear()}`;
      }
    }
    return isoDate;
  };

  const [isPayFastOpen, setIsPayFastOpen] = useState<boolean>(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderHistoryItem | null>(null);
  const [isConfirmationOpen, setIsConfirmationOpen] = useState<boolean>(false);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState<OrderHistoryItem | null>(null);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState<boolean>(false);

  // Dynamic corporate floor selection
  const userCompany = corporateAccounts.find(
    (c) => c.id === currentUser?.companyId || c.domains.includes(currentUser?.email?.split('@')[1] || '')
  ) || corporateAccounts[0];

  // The order goes to the customer's saved site and floor; the database checks both again
  // when the order is created and records the site's street address on it.
  const mySite = customerSite(userCompany, currentUser?.locationName);
  const canChangeFloor = hasDeliveryChoice(userCompany);
  const selectedOrderFloor = currentUser?.deliveryFloor || (mySite ? siteDefaultDropoff(mySite) : '');
  const [isFloorPickerOpen, setIsFloorPickerOpen] = useState<boolean>(false);

  // Support multi-date cart items grouping
  const displayItems: CartItem[] = cartItems;

  const groupedCartByDate = useMemo(() => {
    const map: Record<string, CartItem[]> = {};
    displayItems.forEach((item: CartItem) => {
      const d = item.targetDeliveryDate || selectedDate;
      if (!map[d]) map[d] = [];
      map[d].push(item);
    });
    return map;
  }, [displayItems, selectedDate]);

  const distinctDates = Object.keys(groupedCartByDate).sort();

  const expiredDates = useMemo(
    () =>
      distinctDates.filter(
        (d) => minutesUntilCutoff(d) <= 0 || Boolean(getSouthAfricanHoliday(d))
      ),
    [distinctDates, deliveryDates]
  );

  const subtotalDisplay = useMemo(() => {
    return displayItems.reduce((sum: number, item: CartItem) => sum + item.totalPrice, 0);
  }, [displayItems]);
  const formattedSubtotal = `R ${subtotalDisplay.toFixed(2)}`;

  // Includes each date's delivery fee and discount. The server has the final say.
  // Every amount on this screen comes from here, so the summary, the Pay button and the
  // PayFast sheet always show the same figure.
  const cartTotals = getCartTotals();
  const formattedAmountDue = `R ${cartTotals.totalZar.toFixed(2)}`;
  const deliveryFeeLabel =
    distinctDates.length > 1 ? `Delivery Fee (${distinctDates.length} delivery days)` : 'Delivery Fee';
  const scheduledDeliveryLabel =
    distinctDates.length > 1
      ? `${distinctDates.length} delivery days`
      : distinctDates.length === 1
      ? formatIsoDateLabel(distinctDates[0]).replace(/ \d{4}$/, '')
      : selectedDateOption
      ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}`
      : 'Selected Date';

  const checkoutPayload = useMemo(
    () => ({
      floor: selectedOrderFloor,
      dates: distinctDates.map((date) => ({
        date,
        items: groupedCartByDate[date].map((item) => ({
          menuItemId: item.menuItem.id,
          size: (item.size || 'standard') as 'standard' | 'large',
          quantity: item.quantity,
          addOns: (item.selectedAddOns || []).map((a) => a.name),
          // Choice ids only: the server looks up names and prices itself.
          options: (item.selectedOptions || []).map((o) => o.choiceId),
          allergyNotes: item.allergyNotes,
        })),
      })),
    }),
    [groupedCartByDate, selectedOrderFloor]
  );
  // Lines whose choices (such as the bread) no longer match the menu. Checkout would refuse them.
  const { catalog: optionsCatalog, isLoaded: optionsLoaded } = useMenuOptions();
  const optionProblems = useMemo(() => {
    const map: Record<string, string> = {};
    if (!optionsLoaded) return map;
    for (const item of displayItems as CartItem[]) {
      const problem = cartLineOptionProblem(item, optionsCatalog);
      if (problem) map[item.id] = problem;
    }
    return map;
  }, [displayItems, optionsCatalog, optionsLoaded]);
  const optionProblemCount = Object.keys(optionProblems).length;

  const totalItemCount = displayItems.reduce((sum: number, item: CartItem) => sum + item.quantity, 0);
  // Discounts cover everything: no PayFast, the server confirms the orders itself (v28).
  const fullyCovered = isFullyCovered(cartTotals.totalZar, totalItemCount);

  const formattedDateLabel = selectedDateOption
    ? `${selectedDateOption.fullFormattedDate}`
    : 'Selected Delivery Date';

  const handlePayPress = () => {
    if (displayItems.length === 0) {
      Alert.alert('Cart is Empty', 'Please add meals from the menu before checking out.');
      return;
    }
    if (expiredDates.length > 0) {
      Alert.alert(
        'Delivery Cutoff Passed',
        'One or more dates in your basket have passed the 9:00 AM SAST cutoff or fall on a public holiday. Clear the marked day before checking out.'
      );
      return;
    }
    if (optionProblemCount > 0) {
      Alert.alert(
        'Choose Again',
        'The choices for a meal in your basket have changed on the menu. Remove the marked meal and add it again with your choices.'
      );
      return;
    }

    setIsPayFastOpen(true);
  };

  const handlePaymentConfirmed = async () => {
    setIsPayFastOpen(false);

    const lastPlaced = await completePaidCheckout();

    if (lastPlaced) {
      setConfirmedOrder(lastPlaced);
    }
    if (onNavigateToTracker) {
      onNavigateToTracker();
    } else {
      setIsConfirmationOpen(true);
    }
  };

  const handleViewInvoice = (order: OrderHistoryItem) => {
    setSelectedInvoiceOrder(order);
    setIsInvoiceOpen(true);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* 1. Header Bar */}
      <View style={[styles.headerBar, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
        {/* Shrinks and truncates so a long date never pushes the home button off a narrow screen. */}
        <View style={{ flex: 1, minWidth: 0, marginRight: 12 }}>
          <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.textPrimary }]}>Review & Checkout</Text>
          <Text numberOfLines={1} style={[styles.headerSubtitle, { color: theme.primary }]}>
            Scheduled Delivery: {scheduledDeliveryLabel} • Lunchtime delivery
          </Text>
        </View>
        <TouchableOpacity
          onPress={onNavigateToMenu}
          style={[styles.menuBtn, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
        >
          <Ionicons name="home-outline" size={18} color={theme.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 2. Delivery Site Verification Card with Floor Selection */}
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.cardHeaderRowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="business" size={18} color={theme.textPrimary} />
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Delivery Destination</Text>
            </View>
            {canChangeFloor && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setIsFloorPickerOpen(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Change delivery destination"
                style={[styles.changeFloorPill, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}
              >
                <Ionicons name="swap-vertical" size={13} color={theme.textPrimary} />
                <Text style={[styles.changeFloorPillText, { color: theme.textPrimary }]}>Change</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={[styles.siteBox, { backgroundColor: theme.surfaceHighlight }]}>
            <Ionicons name="location-sharp" size={18} color={theme.textPrimary} />
            <View style={styles.siteInfo}>
              <Text style={[styles.siteName, { color: theme.textPrimary }]}>
                {userCompany?.companyName || currentUser?.companyName || 'Corporate Partner'}
              </Text>
              <Text style={[styles.siteAddress, { color: theme.textSecondary }]}>
                {mySite ? `${siteLabel(mySite)}\n${mySite.streetAddress}` : currentUser?.locationName || currentUser?.buildingName || 'Your company site'}
              </Text>
              {!!selectedOrderFloor && (
                <Text style={[styles.siteFloor, { color: theme.textPrimary }]}>
                  {selectedOrderFloor}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* 3. Scheduled Items List */}
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.cardHeaderRow}>
            <Ionicons name="restaurant" size={18} color={theme.textPrimary} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              Scheduled Items ({totalItemCount})
            </Text>
          </View>

          {displayItems.length === 0 ? (
            <View style={styles.emptyCartBox}>
              <Ionicons name="cart-outline" size={36} color={theme.textMuted} />
              <Text style={[styles.emptyCartTitle, { color: theme.textPrimary }]}>No meals scheduled</Text>
              <Text style={[styles.emptyCartSubtitle, { color: theme.textSecondary }]}>
                Browse our advance 14-weekday menu to schedule your lunch.
              </Text>
              <TouchableOpacity
                onPress={onNavigateToMenu}
                style={[styles.exploreBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.exploreBtnText, { color: theme.onPrimary }]}>Browse Menu</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.itemsList}>
              {distinctDates.map((dKey) => {
                const dItems = groupedCartByDate[dKey] || [];
                const isExpired = expiredDates.includes(dKey);
                return (
                <View key={dKey} style={styles.dateGroupContainer}>
                  <View
                    style={[
                      styles.dateGroupHeader,
                      {
                        backgroundColor: isExpired ? theme.errorSurface : theme.surfaceHighlight,
                        borderColor: isExpired ? theme.errorBorder : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <View style={styles.dateGroupHeaderLeft}>
                      <Ionicons
                        name={isExpired ? 'alert-circle-outline' : 'calendar-outline'}
                        size={14}
                        color={isExpired ? theme.error : theme.textPrimary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.dateGroupHeaderTitle, { color: isExpired ? theme.error : theme.textPrimary }]}
                      >
                        {formatIsoDateLabel(dKey)}
                      </Text>
                      <Text style={[styles.dateGroupHeaderCount, { color: isExpired ? theme.error : theme.textSecondary }]}>
                        ({dItems.reduce((s: number, i: CartItem) => s + i.quantity, 0)})
                      </Text>
                    </View>
                    <TouchableOpacity
                      testID={`clear-date-${dKey}`}
                      onPress={() => clearCartForDate(dKey)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Clear items for ${formatIsoDateLabel(dKey)}`}
                      style={styles.clearDayBtn}
                    >
                      <Ionicons name="trash-outline" size={14} color={isExpired ? theme.error : theme.textMuted} />
                      <Text style={[styles.clearDayText, { color: isExpired ? theme.error : theme.textMuted }]}>
                        Clear
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {isExpired && (
                    <Text testID={`expired-date-notice-${dKey}`} style={[styles.expiredDateNotice, { color: theme.error }]}>
                      Ordering for this day has closed. Clear this day to continue checking out.
                    </Text>
                  )}

                  {dItems.map((cartItem) => (
                    <View
                      key={cartItem.id}
                      style={[styles.itemRow, { borderBottomColor: theme.surfaceBorder }]}
                    >
                      <View style={styles.itemInfo}>
                        <View style={styles.itemNameRow}>
                          <Text style={[styles.itemTitle, { color: theme.textPrimary }]}>
                            {cartItem.menuItem.name}
                          </Text>
                          {cartItem.size === 'large' && (
                            <View style={[styles.sizeTag, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}>
                              <Text style={[styles.sizeTagText, { color: theme.textPrimary }]}>Large</Text>
                            </View>
                          )}
                        </View>

                        {cartItem.selectedOptions && cartItem.selectedOptions.length > 0 && (
                          <Text style={[styles.itemAddOnsText, { color: theme.textSecondary }]}>
                            {describeOptions(cartItem.selectedOptions)}
                          </Text>
                        )}

                        {cartItem.selectedAddOns && cartItem.selectedAddOns.length > 0 && (
                          <Text style={[styles.itemAddOnsText, { color: theme.textSecondary }]}>
                            + {cartItem.selectedAddOns.map((a: { name: string; price: number }) => `${a.name} (+R${a.price.toFixed(0)})`).join(', ')}
                          </Text>
                        )}

                        {optionProblems[cartItem.id] ? (
                          <Text testID={`option-problem-${cartItem.id}`} style={[styles.itemAddOnsText, { color: theme.error, fontWeight: '700' }]}>
                            {optionProblems[cartItem.id]} Remove this meal and add it again.
                          </Text>
                        ) : null}

                        <Text style={[styles.itemPrice, { color: theme.textPrimary }]}>
                          R {cartItem.totalPrice.toFixed(2)} ({cartItem.quantity} x R {cartItem.unitPrice.toFixed(2)})
                        </Text>

                        {cartItem.allergyNotes ? (
                          <View style={[styles.notePill, { backgroundColor: theme.goldWarningSurface, borderColor: theme.goldWarningBorder }]}>
                            <Ionicons name="alert-circle-outline" size={12} color={theme.goldWarning} />
                            <Text style={[styles.noteText, { color: theme.goldWarning }]}>
                              Note: {cartItem.allergyNotes}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {/* Quantity Stepper */}
                      <View style={styles.qtyBox}>
                        <TouchableOpacity
                          onPress={() => updateQuantity(cartItem.id, cartItem.quantity - 1)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={cartItem.quantity === 1 ? `Remove ${cartItem.menuItem.name}` : `Decrease quantity of ${cartItem.menuItem.name}`}
                          style={[styles.qtyBtn, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorderLight }]}
                        >
                          <Ionicons
                            name={cartItem.quantity === 1 ? 'trash-outline' : 'remove'}
                            size={15}
                            color={cartItem.quantity === 1 ? theme.error : theme.textPrimary}
                          />
                        </TouchableOpacity>
                        <Text style={[styles.qtyNumber, { color: theme.textPrimary }]}>{cartItem.quantity}</Text>
                        <TouchableOpacity
                          onPress={() => updateQuantity(cartItem.id, cartItem.quantity + 1)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase quantity of ${cartItem.menuItem.name}`}
                          style={[styles.qtyBtn, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorderLight }]}
                        >
                          <Ionicons name="add" size={15} color={theme.textPrimary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
                );
              })}
            </View>
          )}
        </View>

        {/* 4. Order Financial Summary Card */}
        {displayItems.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Financial Summary</Text>

            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Item Subtotal</Text>
              <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>{formattedSubtotal}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>{deliveryFeeLabel}</Text>
              <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>
                {cartTotals.deliveryFee > 0 ? `R ${cartTotals.deliveryFee.toFixed(2)}` : 'R 0.00 (Free)'}
              </Text>
            </View>

            {/* Each reduction on its own line, only when it applies. Worked out per delivery day. */}
            {(
              [
                ['Company Discount', cartTotals.companyDiscountZar],
                ['Company Meal Subsidy', cartTotals.mealSubsidyZar],
                ['Your Personal Discount', cartTotals.personalDiscountZar],
              ] as const
            )
              .filter(([, amount]) => amount > 0)
              .map(([label, amount]) => (
                <View key={label} style={styles.summaryRow}>
                  <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>{label}</Text>
                  <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>-R {amount.toFixed(2)}</Text>
                </View>
              ))}

            <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: theme.textPrimary }]}>Total Due</Text>
              <Text style={[styles.totalValue, { color: theme.textPrimary }]}>{formattedAmountDue}</Text>
            </View>
          </View>
        )}

        {/* 5. Operational Cutoff & No-Refund Guardrail Card */}
        <View style={[styles.cutoffCard, { backgroundColor: theme.goldWarningSurface, borderColor: theme.goldWarningBorder }]}>
          <Ionicons name="warning" size={20} color={theme.goldWarning} />
          <View style={styles.cutoffTextContainer}>
            <Text style={[styles.cutoffHeading, { color: theme.goldWarning }]}>STRICT CUTOFF & NO-REFUND POLICY</Text>
            <Text style={[styles.cutoffBody, { color: theme.textPrimary }]}>
              Ingredients are prepped in advance for zero waste. Orders cannot be modified, canceled, or refunded once the 9:00 AM SAST cutoff, two business days before delivery, passes.
            </Text>
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* 6. Checkout CTA Button */}
      {displayItems.length > 0 && (
        <View style={floatingBarStyles.container}>
          <TouchableOpacity
            testID="checkout-pay-button"
            activeOpacity={0.9}
            onPress={handlePayPress}
            style={[
              floatingBarStyles.innerBar,
              styles.payBtn,
              {
                backgroundColor: theme.primary,
                borderColor: theme.primaryGlow,
                shadowColor: isDark ? '#000000' : '#09090B',
              },
            ]}
          >
            <Text style={[floatingBarStyles.totalPrice, { color: theme.onPrimary }]}>
              {fullyCovered ? 'Confirm Order (R 0.00) →' : `Pay ${formattedAmountDue} with PayFast →`}
            </Text>
            <Text style={[floatingBarStyles.dateLabel, { color: theme.onPrimary, opacity: 0.65 }]}>
              {fullyCovered ? 'Covered in full by your company' : 'Secured by PayFast • Instant EFT & Card'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* PayFast Modal */}
      <PayFastModal
        visible={isPayFastOpen}
        totalZarFormatted={formattedAmountDue}
        amountDue={cartTotals.totalZar}
        checkoutPayload={checkoutPayload}
        itemCount={totalItemCount}
        selectedDateOption={selectedDateOption}
        deliveryDatesSummary={scheduledDeliveryLabel}
        userLocation={`${userCompany?.companyName || currentUser?.companyName || 'Corporate Partner'}${selectedOrderFloor ? ` • ${selectedOrderFloor}` : ''}`}
        userEmail={currentUser?.email || ''}
        onClose={() => setIsPayFastOpen(false)}
        onPaymentConfirmed={handlePaymentConfirmed}
      />

      {/* Order Confirmation Modal */}
      <OrderConfirmationModal
        visible={isConfirmationOpen}
        order={confirmedOrder}
        onClose={() => {
          setIsConfirmationOpen(false);
          onNavigateToMenu();
        }}
        onViewInvoice={handleViewInvoice}
        onTrackOrder={onNavigateToTracker}
      />

      {/* Tax Invoice Modal */}
      <TaxInvoiceModal
        visible={isInvoiceOpen}
        order={selectedInvoiceOrder}
        onClose={() => setIsInvoiceOpen(false)}
      />

      {/* Site and floor picker: choices come from the company's record only */}
      <DeliveryPointPickerModal
        visible={isFloorPickerOpen}
        company={userCompany}
        currentLocationName={currentUser?.locationName}
        currentFloor={currentUser?.deliveryFloor}
        onSave={updateDeliveryPoint}
        onClose={() => setIsFloorPickerOpen(false)}
      />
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
    fontSize: 22,
    fontWeight: '700',
    fontFamily: typography.heading,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  menuBtn: {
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
    paddingBottom: 110,
  },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
    gap: 8,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardHeaderRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardIconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
  },
  cardSectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  companyName: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 1,
  },
  siteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    marginTop: 6,
  },
  siteInfo: {
    flex: 1,
    gap: 2,
  },
  siteName: {
    fontSize: 14,
    fontWeight: '800',
  },
  siteAddress: {
    fontSize: 12,
  },
  siteFloor: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  changeFloorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  changeFloorPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  floorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  editFloorLink: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  locationDetailBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    marginTop: 4,
  },
  locationDetailText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  changeFloorLink: {
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  changeFloorText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyCartBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  emptyCartTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyCartSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  exploreBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  exploreBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itemsList: {
    marginTop: 4,
  },
  dateGroupContainer: {
    marginBottom: 12,
  },
  dateGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 4,
  },
  dateGroupHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateGroupHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  dateGroupHeaderCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  clearDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  clearDayText: {
    fontSize: 11,
    fontWeight: '600',
  },
  expiredDateNotice: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  itemInfo: {
    flex: 1,
    paddingRight: 10,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  sizeTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  sizeTagText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  itemAddOnsText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  notePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 0.5,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  noteText: {
    fontSize: 11,
    fontWeight: '600',
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyNumber: {
    fontSize: 14,
    fontWeight: '800',
    minWidth: 16,
    textAlign: 'center',
  },
  clearDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 6,
  },
  clearDateText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    marginVertical: 6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  cutoffCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 12,
    marginBottom: 12,
  },
  cutoffTextContainer: {
    flex: 1,
  },
  cutoffHeading: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  cutoffBody: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  bottomSpacer: {
    height: 140,
  },
  // The Home bar lays out a row; the pay button stacks its two lines in the centre.
  payBtn: {
    flexDirection: 'column',
    justifyContent: 'center',
  },
});
