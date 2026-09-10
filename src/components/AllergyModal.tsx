import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuItem, DeliveryDateOption, MenuAddOn } from '../types';
import { useTheme } from '../theme/ThemeContext';
import { generateWeekdayOptions, groupWeekdaysByWeek } from '../utils/sastTime';

interface AllergyModalProps {
  visible: boolean;
  item?: MenuItem | null;
  dish?: MenuItem | null;
  selectedDateOption?: DeliveryDateOption;
  selectedDateFormatted?: string;
  availableDates?: DeliveryDateOption[];
  onClose: () => void;
  onConfirm: (
    item: MenuItem,
    quantity: number,
    notes: string,
    size?: 'standard' | 'large',
    selectedAddOns?: MenuAddOn[],
    dateAllocations?: { dateString: string; quantity: number }[]
  ) => void;
}

export const AllergyModal: React.FC<AllergyModalProps> = ({
  visible,
  item,
  dish,
  selectedDateOption,
  selectedDateFormatted,
  availableDates,
  onClose,
  onConfirm,
}) => {
  const activeDish = dish || item || null;
  const { theme, isDark } = useTheme();

  const isStandardMenu = activeDish?.menuType === 'standard';

  // Only dates whose 48-hour 9:00 AM SAST cutoff has not passed are orderable and selectable
  const orderableWeekdays = useMemo(() => {
    const source =
      availableDates && availableDates.length > 0
        ? availableDates
        : generateWeekdayOptions(undefined, 14);
    return source.filter((d) => d.isAvailable && !d.isLocked);
  }, [availableDates]);

  // Dynamically group available weekdays into calendar weeks (up to 2 weeks ahead)
  const dateWeekGroups = useMemo(() => {
    return groupWeekdaysByWeek(orderableWeekdays, undefined, 2);
  }, [orderableWeekdays]);

  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<'standard' | 'large'>('standard');
  const [selectedAddOns, setSelectedAddOns] = useState<MenuAddOn[]>([]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [dateQuantities, setDateQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    if (visible) {
      setQuantity(1);
      setNotes('');
      setSelectedSize('standard');
      setSelectedAddOns([]);
      // Select active selectedDateOption if it is available and not locked,
      // otherwise default strictly to the first orderable weekday (never a locked date).
      const activeOrderableDate =
        selectedDateOption && selectedDateOption.isAvailable && !selectedDateOption.isLocked
          ? selectedDateOption.dateString
          : orderableWeekdays[0]?.dateString || '';
      setSelectedDates(activeOrderableDate ? [activeOrderableDate] : []);
      setDateQuantities(activeOrderableDate ? { [activeOrderableDate]: 1 } : {});
    }
  }, [visible, activeDish, selectedDateOption, orderableWeekdays]);

  const hasLargeOption = !!activeDish?.prices?.large;
  const standardPrice = activeDish?.prices?.standard || activeDish?.price || 0;
  const largePrice = activeDish?.prices?.large || standardPrice;
  const basePrice = selectedSize === 'large' ? largePrice : standardPrice;

  const availableAddOns: MenuAddOn[] = activeDish?.addOns || [];

  const handleToggleAddOn = (addOn: MenuAddOn) => {
    setSelectedAddOns((prev) => {
      const exists = prev.some((a) => a.name === addOn.name);
      if (exists) {
        return prev.filter((a) => a.name !== addOn.name);
      } else {
        return [...prev, addOn];
      }
    });
  };

  const isAddOnSelected = (addOnName: string) => {
    return selectedAddOns.some((a) => a.name === addOnName);
  };

  const handleToggleDate = (dateStr: string) => {
    const isOrderable = orderableWeekdays.some((d) => d.dateString === dateStr);
    if (!isOrderable) return;

    setSelectedDates((prev) => {
      if (prev.includes(dateStr)) {
        const next = prev.filter((d) => d !== dateStr);
        setDateQuantities((prevQ) => {
          const nextQ = { ...prevQ };
          delete nextQ[dateStr];
          return nextQ;
        });
        return next;
      } else {
        setDateQuantities((prevQ) => ({ ...prevQ, [dateStr]: 1 }));
        return [...prev, dateStr];
      }
    });
  };

  const handleClearDates = () => {
    setSelectedDates([]);
    setDateQuantities({});
  };

  const handleDateQtyChange = (dateStr: string, newQty: number) => {
    if (newQty < 1 || newQty > 20) return;
    setDateQuantities((prev) => ({ ...prev, [dateStr]: newQty }));
  };

  const totalPortions = (!isStandardMenu || selectedDates.length <= 1)
    ? quantity
    : selectedDates.reduce((sum, d) => sum + (dateQuantities[d] || 1), 0);

  const addOnsTotal = selectedAddOns.reduce((sum, a) => sum + a.price, 0);
  const singlePortionTotal = basePrice + addOnsTotal;
  const totalCalculated = (totalPortions * singlePortionTotal).toFixed(2);

  const dateFormatted =
    selectedDateFormatted ||
    (selectedDateOption
      ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}`
      : 'Selected Date');

  const handleIncrement = () => setQuantity((q) => Math.min(20, q + 1));
  const handleDecrement = () => setQuantity((q) => Math.max(1, q - 1));

  const handleAdd = () => {
    if (!activeDish) return;
    if (isStandardMenu && selectedDates.length > 0) {
      const dateAllocations = selectedDates.map((d) => ({
        dateString: d,
        quantity: selectedDates.length >= 2 ? (dateQuantities[d] || 1) : quantity,
      }));
      onConfirm(activeDish, totalPortions, notes, selectedSize, selectedAddOns, dateAllocations);
    } else {
      onConfirm(activeDish, quantity, notes, selectedSize, selectedAddOns);
    }
    onClose();
  };

  if (!activeDish) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={[
                styles.bottomSheet,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.surfaceBorderLight,
                },
              ]}
            >
              {/* Handle Bar */}
              <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorderLight }]} />

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {/* Header */}
                <View style={styles.headerRow}>
                  <View style={styles.titleWrapper}>
                    {activeDish.categoryName && (
                      <View style={[styles.categoryBadge, { backgroundColor: theme.surfaceHighlight, borderColor: theme.surfaceBorder }]}>
                        <Text style={[styles.categoryBadgeText, { color: theme.textSecondary }]}>
                          {activeDish.categoryName}
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.dishTitle, { color: theme.textPrimary }]}>{activeDish.name}</Text>
                    <Text style={[styles.unitPriceText, { color: theme.primary }]}>
                      R {singlePortionTotal.toFixed(2)} each
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={onClose}
                    style={[styles.closeButton, { backgroundColor: theme.surface }]}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="close" size={22} color={theme.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* 1. Size Selection (Standard vs Large) */}
                {hasLargeOption && (
                  <View style={styles.sectionContainer}>
                    <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                      SELECT PORTION SIZE
                    </Text>
                    <View style={styles.sizeRow}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => setSelectedSize('standard')}
                        style={[
                          styles.sizeChip,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                          },
                          selectedSize === 'standard' && {
                            backgroundColor: isDark ? '#FFFFFF' : '#000000',
                            borderColor: isDark ? '#FFFFFF' : '#000000',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sizeChipTitle,
                            { color: theme.textPrimary },
                            selectedSize === 'standard' && { color: isDark ? '#000000' : '#FFFFFF' },
                          ]}
                        >
                          Standard Size
                        </Text>
                        <Text
                          style={[
                            styles.sizeChipPrice,
                            { color: theme.textSecondary },
                            selectedSize === 'standard' && { color: isDark ? '#000000' : '#FFFFFF' },
                          ]}
                        >
                          R {standardPrice.toFixed(2)}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => setSelectedSize('large')}
                        style={[
                          styles.sizeChip,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.surfaceBorder,
                          },
                          selectedSize === 'large' && {
                            backgroundColor: isDark ? '#FFFFFF' : '#000000',
                            borderColor: isDark ? '#FFFFFF' : '#000000',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sizeChipTitle,
                            { color: theme.textPrimary },
                            selectedSize === 'large' && { color: isDark ? '#000000' : '#FFFFFF' },
                          ]}
                        >
                          Large Size
                        </Text>
                        <Text
                          style={[
                            styles.sizeChipPrice,
                            { color: theme.textSecondary },
                            selectedSize === 'large' && { color: isDark ? '#000000' : '#FFFFFF' },
                          ]}
                        >
                          R {largePrice.toFixed(2)}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* 2. Category Add-Ons (Optional) */}
                {availableAddOns.length > 0 && (
                  <View style={styles.sectionContainer}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                        CUSTOMIZE & ADD-ONS
                      </Text>
                      <Text style={[styles.optionalTag, { color: theme.textMuted }]}>Optional</Text>
                    </View>

                    <View style={styles.addOnsGrid}>
                      {availableAddOns.map((addOn) => {
                        const selected = isAddOnSelected(addOn.name);
                        return (
                          <TouchableOpacity
                            key={addOn.name}
                            activeOpacity={0.75}
                            onPress={() => handleToggleAddOn(addOn)}
                            style={[
                              styles.addOnItem,
                              {
                                backgroundColor: theme.surface,
                                borderColor: theme.surfaceBorder,
                              },
                              selected && {
                                borderColor: theme.primary,
                                backgroundColor: theme.primaryMuted,
                              },
                            ]}
                          >
                            <View style={styles.addOnLeft}>
                              <Ionicons
                                name={selected ? 'checkbox' : 'square-outline'}
                                size={18}
                                color={selected ? theme.primary : theme.textMuted}
                              />
                              <Text style={[styles.addOnName, { color: theme.textPrimary }]}>
                                {addOn.name}
                              </Text>
                            </View>
                            <Text style={[styles.addOnPrice, { color: theme.primary }]}>
                              +R {addOn.price.toFixed(2)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* 3. Deliver On (Optional) Multi-Date Selection (Standard Menu Only) */}
                {isStandardMenu && (
                  <View style={styles.sectionContainer}>
                    <View style={styles.sectionHeaderRow}>
                      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                        DELIVER ON (OPTIONAL)
                      </Text>
                      {selectedDates.length > 0 && (
                        <TouchableOpacity onPress={handleClearDates}>
                          <Text style={[styles.clearActionText, { color: theme.textPrimary }]}>
                            Clear
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    <Text style={[styles.deliverOnSubtitle, { color: theme.textSecondary }]}>
                      Defaults to the day you're ordering for. Add more weekdays to pre-order the same dish up to 2 weeks ahead, or clear them all for an undated order.
                    </Text>

                    {/* Dynamically grouped orderable week dates (matches img_1.png) */}
                    {dateWeekGroups.map((group, groupIdx) => (
                      <View key={group.label} style={[styles.weekGroupContainer, groupIdx > 0 && { marginTop: 10 }]}>
                        <Text style={[styles.weekGroupLabel, { color: theme.textMuted }]}>
                          {group.label}
                        </Text>
                        <View style={styles.datesPillRow}>
                          {group.days.map((day) => {
                            const isSelected = selectedDates.includes(day.dateString);
                            const monthLabel = day.monthName === 'Sep' ? 'Sept' : day.monthName;
                            return (
                              <TouchableOpacity
                                key={day.dateString}
                                testID={`deliver-date-${day.dateString}`}
                                activeOpacity={0.75}
                                onPress={() => handleToggleDate(day.dateString)}
                                style={[
                                  styles.weekdayPill,
                                  {
                                    backgroundColor: isSelected
                                      ? (isDark ? '#FFFFFF' : '#121212')
                                      : (isDark ? '#262628' : '#F1F5F9'),
                                    borderColor: isSelected
                                      ? (isDark ? '#FFFFFF' : '#121212')
                                      : (isDark ? '#3A3A3C' : '#E2E8F0'),
                                    borderWidth: isSelected ? 1.5 : 1,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.weekdayPillText,
                                    {
                                      color: isSelected
                                        ? (isDark ? '#121212' : '#FFFFFF')
                                        : theme.textPrimary,
                                      fontWeight: isSelected ? '700' : '500',
                                    },
                                  ]}
                                >
                                  {day.dayName}, {day.dayNumber} {monthLabel}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* 4. Quantity: Single or QUANTITY PER DAY (img_2.png) */}
                {isStandardMenu && selectedDates.length >= 2 ? (
                  <View style={styles.sectionContainer}>
                    <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                      QUANTITY PER DAY
                    </Text>
                    {selectedDates.map((dStr) => {
                      const dayOpt = orderableWeekdays.find((w) => w.dateString === dStr);
                      const monthLabel = dayOpt?.monthName === 'Sep' ? 'Sept' : dayOpt?.monthName;
                      const dayLabel = dayOpt
                        ? `${dayOpt.dayName}, ${dayOpt.dayNumber} ${monthLabel}`
                        : dStr;
                      const currentQty = dateQuantities[dStr] || 1;

                      return (
                        <View key={dStr} style={styles.perDayRow}>
                          <Text style={[styles.perDayLabel, { color: theme.textPrimary }]}>
                            {dayLabel}
                          </Text>
                          <View
                            style={[
                              styles.perDayStepper,
                              { backgroundColor: isDark ? '#262628' : '#F1F5F9' },
                            ]}
                          >
                            <TouchableOpacity
                              onPress={() => handleDateQtyChange(dStr, currentQty - 1)}
                              disabled={currentQty <= 1}
                              style={[styles.smallStepBtn, currentQty <= 1 && styles.stepButtonDisabled]}
                            >
                              <Ionicons
                                name="remove"
                                size={15}
                                color={currentQty <= 1 ? theme.textMuted : theme.textPrimary}
                              />
                            </TouchableOpacity>
                            <Text
                              style={[
                                styles.perDayQtyNum,
                                { color: theme.textPrimary },
                              ]}
                            >
                              {currentQty}
                            </Text>
                            <TouchableOpacity
                              onPress={() => handleDateQtyChange(dStr, currentQty + 1)}
                              style={styles.smallStepBtn}
                            >
                              <Ionicons name="add" size={15} color={theme.textPrimary} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.sectionContainer}>
                    <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                      QUANTITY
                    </Text>
                    <View style={styles.singleQtyWrapper}>
                      <View
                        style={[
                          styles.singleQtyStepper,
                          { backgroundColor: isDark ? '#262628' : '#F1F5F9' },
                        ]}
                      >
                        <TouchableOpacity
                          onPress={handleDecrement}
                          disabled={quantity <= 1}
                          style={[styles.singleStepBtn, quantity <= 1 && styles.stepButtonDisabled]}
                        >
                          <Ionicons
                            name="remove"
                            size={16}
                            color={quantity <= 1 ? theme.textMuted : theme.textPrimary}
                          />
                        </TouchableOpacity>
                        <Text style={[styles.quantityValue, { color: theme.textPrimary }]}>
                          {quantity}
                        </Text>
                        <TouchableOpacity onPress={handleIncrement} style={styles.singleStepBtn}>
                          <Ionicons name="add" size={16} color={theme.textPrimary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                )}

                {/* 5. Special Notes / Severe Allergies Textarea */}
                <View style={styles.sectionContainer}>
                  <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                    SPECIAL INSTRUCTIONS / ALLERGIES
                  </Text>
                  <TextInput
                    style={[
                      styles.notesInput,
                      {
                        backgroundColor: isDark ? '#262628' : '#F1F5F9',
                        borderColor: isDark ? '#3A3A3C' : '#E2E8F0',
                        color: theme.textPrimary,
                      },
                    ]}
                    placeholder="e.g., No onions, allergy to nuts, extra sauce..."
                    placeholderTextColor={theme.textMuted}
                    multiline
                    numberOfLines={3}
                    value={notes}
                    onChangeText={setNotes}
                    maxLength={180}
                    textAlignVertical="top"
                  />
                </View>

                {/* 6. Add to Cart Button (img_1.png) */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleAdd}
                  style={[
                    styles.confirmButton,
                    { backgroundColor: isDark ? '#FFFFFF' : '#000000' },
                  ]}
                >
                  <Text style={[styles.confirmButtonText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                    Add to Cart • R{totalCalculated}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </KeyboardAvoidingView>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '92%',
    borderTopWidth: 1,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  scrollContent: {
    paddingBottom: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  titleWrapper: {
    flex: 1,
    paddingRight: 12,
    gap: 4,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    marginBottom: 2,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dishTitle: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
  },
  unitPriceText: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionContainer: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  optionalTag: {
    fontSize: 11,
    fontWeight: '500',
  },
  sizeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sizeChip: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  sizeChipTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  sizeChipPrice: {
    fontSize: 12,
    fontWeight: '600',
  },
  addOnsGrid: {
    gap: 8,
  },
  addOnItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  addOnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  addOnName: {
    fontSize: 13,
    fontWeight: '600',
  },
  addOnPrice: {
    fontSize: 13,
    fontWeight: '700',
  },
  notesInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13,
    minHeight: 70,
  },
  stepperSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  stepperLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  stepperSublabel: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  stepButtonDisabled: {
    opacity: 0.4,
  },
  quantityValue: {
    fontSize: 16,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
  confirmButton: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
    marginTop: 4,
  },
  confirmButtonText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  clearActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  deliverOnSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
    marginBottom: 10,
  },
  weekGroupContainer: {
    marginBottom: 4,
  },
  weekGroupLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  datesPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  weekdayPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayPillText: {
    fontSize: 11.5,
  },
  perDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  perDayLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  perDayStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 10,
  },
  smallStepBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  perDayQtyNum: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 20,
    textAlign: 'center',
  },
  singleQtyWrapper: {
    flexDirection: 'row',
  },
  singleQtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  singleStepBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
});
