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
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuItem, DeliveryDateOption, MenuAddOn, SelectedOption } from '../types';
import { useMenuOptions } from '../context/MenuOptionsContext';
import { checkChoices, groupRuleText, optionsPrice, selectedOptionsFor, canBeOrderedWithOptions } from '../utils/menuOptions';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import {
  CUSTOMER_VISIBLE_OPEN_DAYS,
  generateWeekdayOptions,
  groupWeekdaysByWeek,
  minutesUntilCutoff,
  shortCutoffLabel,
  timeUntilCutoff,
} from '../utils/sastTime';
import { MENU_CATEGORIES, getCategoryHeroImage } from '../data/mockData';
import { RemoteImage } from './RemoteImage';

interface AllergyModalProps {
  visible: boolean;
  item?: MenuItem | null;
  dish?: MenuItem | null;
  selectedDateOption?: DeliveryDateOption;
  selectedDateFormatted?: string;
  availableDates?: DeliveryDateOption[];
  /** The dish's category image as set in Menu Catalog. Falls back to a built-in image. */
  heroImage?: string;
  onClose: () => void;
  onConfirm: (
    item: MenuItem,
    quantity: number,
    notes: string,
    size?: 'standard' | 'large',
    selectedAddOns?: MenuAddOn[],
    dateAllocations?: { dateString: string; quantity: number }[],
    selectedOptions?: SelectedOption[]
  ) => void;
  onNavigateToCheckout?: () => void;
  onOpenDateSelector?: () => void;
}

// The cutoff notice shows once per session, and again (once per date) when the date being
// ordered closes in under two hours.
let hasSeenCutoffSession = false;
const warnedClosingDates = new Set<string>();
const CLOSING_SOON_MINUTES = 120;

export const AllergyModal: React.FC<AllergyModalProps> = ({
  visible,
  item,
  dish,
  selectedDateOption,
  selectedDateFormatted,
  availableDates,
  heroImage,
  onClose,
  onConfirm,
  onNavigateToCheckout,
  onOpenDateSelector,
}) => {
  const activeDish = dish || item || null;
  const { theme, isDark } = useTheme();

  const isStandardMenu = activeDish?.menuType === 'standard';

  // Cutoff notice popup state, and the delivery date it describes
  const [showCutoffNotice, setShowCutoffNotice] = useState<boolean>(false);
  const [cutoffNoticeDate, setCutoffNoticeDate] = useState<string>('');

  // Post-add 3-choice bottom modal state
  const [showPostAddChoice, setShowPostAddChoice] = useState<boolean>(false);
  const [addedDeliveryDayName, setAddedDeliveryDayName] = useState<string>('Wednesday');
  const [addedDaysCount, setAddedDaysCount] = useState<number>(1);
  const [addedTotalPortions, setAddedTotalPortions] = useState<number>(1);

  // Index into dateWeekGroups
  const [activeWeekTab, setActiveWeekTab] = useState<number>(0);

  // The same open days the delivery calendar offers, so every date there can be picked here
  const orderableWeekdays = useMemo(() => {
    const source =
      availableDates && availableDates.length > 0
        ? availableDates
        : generateWeekdayOptions(undefined, 14);
    return source.filter((d) => d.isAvailable && !d.isLocked).slice(0, CUSTOMER_VISIBLE_OPEN_DAYS);
  }, [availableDates]);

  const dateWeekGroups = useMemo(() => groupWeekdaysByWeek(orderableWeekdays), [orderableWeekdays]);

  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<'standard' | 'large'>('standard');
  const [selectedAddOns, setSelectedAddOns] = useState<MenuAddOn[]>([]);
  // Options such as the type of bread. Required groups must be answered before adding.
  const { groupsFor } = useMenuOptions();
  const optionGroups = useMemo(() => groupsFor(activeDish), [groupsFor, activeDish]);
  const [chosenOptionIds, setChosenOptionIds] = useState<string[]>([]);
  const [showOptionErrors, setShowOptionErrors] = useState<boolean>(false);
  const optionCheck = useMemo(
    () => checkChoices(optionGroups, chosenOptionIds, activeDish?.name),
    [optionGroups, chosenOptionIds, activeDish?.name]
  );
  const optionsOrderable = canBeOrderedWithOptions(optionGroups);
  const chosenOptions = useMemo(() => selectedOptionsFor(optionGroups, chosenOptionIds), [optionGroups, chosenOptionIds]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  useEffect(() => {
    if (visible && activeDish) {
      setQuantity(1);
      setNotes('');
      setSelectedSize('standard');
      setSelectedAddOns([]);
      setChosenOptionIds([]);
      setShowOptionErrors(false);
      setShowPostAddChoice(false);

      const activeOrderableDate =
        selectedDateOption && selectedDateOption.isAvailable && !selectedDateOption.isLocked
          ? selectedDateOption.dateString
          : orderableWeekdays[0]?.dateString || '';

      // Cutoff notice for the date being ordered
      const closingSoon =
        Boolean(activeOrderableDate) &&
        !warnedClosingDates.has(activeOrderableDate) &&
        minutesUntilCutoff(activeOrderableDate) <= CLOSING_SOON_MINUTES;
      if (!hasSeenCutoffSession || closingSoon) {
        hasSeenCutoffSession = true;
        if (closingSoon) warnedClosingDates.add(activeOrderableDate);
        setCutoffNoticeDate(activeOrderableDate);
        setShowCutoffNotice(true);
      } else {
        setShowCutoffNotice(false);
      }
      setSelectedDates(activeOrderableDate ? [activeOrderableDate] : []);

      const selectedWeek = dateWeekGroups.findIndex((g) =>
        g.days.some((d) => d.dateString === activeOrderableDate)
      );
      setActiveWeekTab(Math.max(selectedWeek, 0));
    }
    // Runs when the modal opens or the dish changes. The calendar refreshes every minute, and
    // re-running on that would wipe the customer's notes, quantity and chosen days mid-order.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, activeDish]);

  // Cutoff details for the notice and under the date picker
  const cutoffNoticeOption =
    orderableWeekdays.find((d) => d.dateString === cutoffNoticeDate) || orderableWeekdays[0];
  const cutoffNoticeCountdown = cutoffNoticeOption ? timeUntilCutoff(cutoffNoticeOption.dateString) : '';
  const upcomingCutoffs = orderableWeekdays.slice(0, 5);
  const earliestSelectedOption = orderableWeekdays.find((d) => selectedDates.includes(d.dateString));
  const earliestSelectedCountdown = earliestSelectedOption ? timeUntilCutoff(earliestSelectedOption.dateString) : '';

  const hasLargeOption = !!activeDish?.prices?.large;
  const standardPrice = activeDish?.prices?.standard || activeDish?.price || 0;
  const largePrice = activeDish?.prices?.large || standardPrice;
  const basePrice = selectedSize === 'large' ? largePrice : standardPrice;

  const availableAddOns: MenuAddOn[] = activeDish?.addOns || [];

  // Hero image resolution (strictly per category as specified)
  const heroImageUrl = useMemo(() => {
    if (heroImage) return heroImage;
    if (!activeDish) return 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=80';
    return getCategoryHeroImage(activeDish.categoryId, activeDish.categoryName);
  }, [activeDish, heroImage]);

  const handleToggleAddOn = (addOn: MenuAddOn) => {
    setSelectedAddOns((prev) => {
      const exists = prev.some((a) => a.name === addOn.name);
      if (exists) {
        return prev.filter((a) => a.name !== addOn.name);
      }
      return [...prev, addOn];
    });
  };

  // One-choice groups behave like radio buttons; others toggle up to their maximum.
  const handleToggleChoice = (groupId: string, choiceId: string) => {
    const group = optionGroups.find((g) => g.id === groupId);
    if (!group) return;
    const choice = group.choices.find((c) => c.id === choiceId);
    if (!choice || !choice.isAvailable) return;
    setChosenOptionIds((prev) => {
      const inGroup = new Set(group.choices.map((c) => c.id));
      if (prev.includes(choiceId)) return prev.filter((id) => id !== choiceId);
      if (group.maxChoices === 1) return [...prev.filter((id) => !inGroup.has(id)), choiceId];
      const pickedInGroup = prev.filter((id) => inGroup.has(id)).length;
      return pickedInGroup >= group.maxChoices ? prev : [...prev, choiceId];
    });
  };

  const handleToggleDate = (dateStr: string) => {
    const isOrderable = orderableWeekdays.some((d) => d.dateString === dateStr);
    if (!isOrderable) return;

    setSelectedDates((prev) => {
      if (prev.includes(dateStr)) {
        if (prev.length === 1) return prev; // Keep at least 1 date selected
        return prev.filter((d) => d !== dateStr);
      }
      return [...prev, dateStr];
    });
  };

  const handleClearDates = () => {
    if (orderableWeekdays[0]?.dateString) {
      setSelectedDates([orderableWeekdays[0].dateString]);
    }
  };

  const activeDayCount = isStandardMenu && selectedDates.length > 0 ? selectedDates.length : 1;
  const totalPortions = quantity * activeDayCount;

  const addOnsTotal = selectedAddOns.reduce((sum, a) => sum + a.price, 0);
  const singlePortionTotal = basePrice + addOnsTotal + optionsPrice(chosenOptions);
  const totalCalculated = (totalPortions * singlePortionTotal).toFixed(2);

  const handleIncrement = () => setQuantity((q) => Math.min(20, q + 1));
  const handleDecrement = () => setQuantity((q) => Math.max(1, q - 1));

  const handleAdd = () => {
    if (!activeDish) return;
    if (!optionCheck.ok) {
      setShowOptionErrors(true);
      return;
    }

    // Record delivery day summary for the post-add confirmation sheet
    const targetDateStr = selectedDates[0] || selectedDateOption?.dateString || '';
    const matchedDate = orderableWeekdays.find((d) => d.dateString === targetDateStr);
    const dayName = matchedDate ? matchedDate.dayName : 'selected day';
    setAddedDeliveryDayName(dayName);
    setAddedDaysCount(activeDayCount);
    setAddedTotalPortions(totalPortions);

    if (isStandardMenu && selectedDates.length > 0) {
      const dateAllocations = selectedDates.map((d) => ({
        dateString: d,
        quantity,
      }));
      onConfirm(activeDish, totalPortions, notes, selectedSize, selectedAddOns, dateAllocations, chosenOptions);
    } else {
      onConfirm(activeDish, quantity, notes, selectedSize, selectedAddOns, undefined, chosenOptions);
    }

    // Present the 3 choices modal
    setShowPostAddChoice(true);
  };

  if (!activeDish) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        {/* Background Blur Overlay showing Kitchen Co logo at back */}
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdropTouchArea} />
        </TouchableWithoutFeedback>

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
          {/* Top Handle Bar */}
          <View style={[styles.handleBar, { backgroundColor: theme.surfaceBorder }]} />

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {/* 1. Dish Hero Image */}
            <View style={[styles.heroImageWrapper, { backgroundColor: theme.surface }]}>
              <RemoteImage uri={heroImageUrl} size="banner" style={styles.heroImage} priority="high" />
              <TouchableOpacity
                onPress={onClose}
                style={[styles.floatingCloseBtn, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* 2. Dish Title, Category & Dietary Tags */}
            <View style={styles.titleSection}>
              <View style={styles.categoryRow}>
                {activeDish.categoryName && (
                  <View style={[styles.categoryBadge, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}>
                    <Text style={[styles.categoryBadgeText, { color: theme.primary }]}>
                      {activeDish.categoryName}
                    </Text>
                  </View>
                )}
                {activeDish.dietaryTags?.map((tag) => (
                  <View key={tag} style={[styles.tagBadge, { backgroundColor: theme.tagBackground, borderColor: theme.tagBorder }]}>
                    <Text style={[styles.tagBadgeText, { color: theme.tagText }]}>{tag}</Text>
                  </View>
                ))}
              </View>

              <Text style={[styles.dishTitle, { color: theme.textPrimary }]}>{activeDish.name}</Text>
              <Text style={[styles.unitPriceText, { color: theme.primary }]}>
                R {singlePortionTotal.toFixed(2)} each
              </Text>

              {/* Description */}
              <Text style={[styles.dishDescription, { color: theme.textSecondary }]}>
                {activeDish.description}
              </Text>
              {activeDish.ingredients ? (
                <Text style={[styles.dishIngredients, { color: theme.textMuted }]}>
                  <Text style={{ fontWeight: '700' }}>Ingredients: </Text>
                  {activeDish.ingredients}
                </Text>
              ) : null}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

            {/* 3. Delivery Day Selector (Standard Menu ONLY — Chef's Choice is strictly bound to its rotation date) */}
            {isStandardMenu ? (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                    DELIVERY DAY
                  </Text>
                  {selectedDates.length > 1 && (
                    <TouchableOpacity onPress={handleClearDates}>
                      <Text style={[styles.clearActionText, { color: theme.primary }]}>Reset to 1 Day</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Week Switcher Pills */}
                {dateWeekGroups.length > 1 && (
                  <View style={[styles.weekSwitcherRow, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
                    {dateWeekGroups.map((group, index) => {
                      const isActive = index === activeWeekTab;
                      return (
                        <TouchableOpacity
                          key={group.weekOffset}
                          testID={`week-tab-${group.weekOffset}`}
                          onPress={() => setActiveWeekTab(index)}
                          style={[
                            styles.weekSwitcherBtn,
                            isActive && [styles.weekSwitcherBtnActive, { backgroundColor: theme.primary }],
                          ]}
                        >
                          <Text
                            style={[
                              styles.weekSwitcherText,
                              { color: isActive ? theme.textInverse : theme.textSecondary },
                            ]}
                          >
                            {group.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                {/* Orderable Day Pills for active week */}
                <View style={styles.datesPillRow}>
                  {(dateWeekGroups[activeWeekTab]?.days || orderableWeekdays).map((dayOption: DeliveryDateOption) => {
                    const isSelected = selectedDates.includes(dayOption.dateString);
                    return (
                      <TouchableOpacity
                        key={dayOption.dateString}
                        testID={`deliver-date-${dayOption.dateString}`}
                        activeOpacity={0.75}
                        onPress={() => handleToggleDate(dayOption.dateString)}
                        style={[
                          styles.weekdayPill,
                          {
                            backgroundColor: isSelected ? theme.primary : theme.surface,
                            borderColor: isSelected ? theme.primary : theme.surfaceBorder,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.weekdayPillText,
                            {
                              color: isSelected ? theme.textInverse : theme.textPrimary,
                              fontWeight: isSelected ? '700' : '500',
                            },
                          ]}
                        >
                          {dayOption.dayName}, {dayOption.dayNumber} {dayOption.monthName}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {earliestSelectedOption && (
                  <View testID="selected-date-cutoff" style={styles.selectedCutoffRow}>
                    <Ionicons name="time-outline" size={13} color={theme.textSecondary} />
                    <Text style={[styles.selectedCutoffText, { color: theme.textSecondary }]}>
                      {selectedDates.length > 1 ? 'Earliest cutoff: ' : 'Order by '}
                      <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                        {shortCutoffLabel(earliestSelectedOption)}
                      </Text>
                      {` for ${earliestSelectedOption.dayName} ${earliestSelectedOption.dayNumber} ${earliestSelectedOption.monthName}`}
                      {earliestSelectedCountdown ? ` · closes in ${earliestSelectedCountdown}` : ''}
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                    FIXED ROTATION DELIVERY DAY
                  </Text>
                </View>
                <View
                  testID="chefs-choice-bound-date-card"
                  style={[
                    styles.boundDateCard,
                    {
                      backgroundColor: theme.primaryMuted,
                      borderColor: theme.primary,
                    },
                  ]}
                >
                  <View style={styles.boundDateHeaderRow}>
                    <Ionicons name="lock-closed" size={15} color={theme.primary} />
                    <Text style={[styles.boundDateTitle, { color: theme.primary }]}>
                      {selectedDateOption
                        ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}`
                        : selectedDateFormatted}
                    </Text>
                  </View>
                  <Text style={[styles.boundDateSubtext, { color: theme.textSecondary }]}>
                    Chef&apos;s Choice specials are prepared exclusively for this specific rotation day and cannot be ordered across other dates.
                  </Text>
                </View>
              </View>
            )}

            {/* 4. Portion Size Selection */}
            {hasLargeOption && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                    PORTION SIZE
                  </Text>
                </View>
                <View style={styles.sizeRow}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setSelectedSize('standard')}
                    style={[
                      styles.sizeChip,
                      {
                        backgroundColor: selectedSize === 'standard' ? theme.primary : theme.surface,
                        borderColor: selectedSize === 'standard' ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sizeChipTitle,
                        { color: selectedSize === 'standard' ? theme.textInverse : theme.textPrimary },
                      ]}
                    >
                      Standard Size
                    </Text>
                    <Text
                      style={[
                        styles.sizeChipPrice,
                        { color: selectedSize === 'standard' ? theme.textInverse : theme.textSecondary },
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
                        backgroundColor: selectedSize === 'large' ? theme.primary : theme.surface,
                        borderColor: selectedSize === 'large' ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.sizeChipTitle,
                        { color: selectedSize === 'large' ? theme.textInverse : theme.textPrimary },
                      ]}
                    >
                      Large Size
                    </Text>
                    <Text
                      style={[
                        styles.sizeChipPrice,
                        { color: selectedSize === 'large' ? theme.textInverse : theme.textSecondary },
                      ]}
                    >
                      R {largePrice.toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* 5a. Options, such as the type of bread. Required ones must be chosen. */}
            {optionGroups.map((group) => {
              const required = group.minChoices > 0;
              const single = group.maxChoices === 1;
              const problem = showOptionErrors ? optionCheck.byGroup[group.id] : undefined;
              return (
                <View key={group.id} style={styles.sectionContainer} testID={`option-group-${group.id}`}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionHeading, { color: problem ? theme.error : theme.textSecondary }]}>
                      {group.name.toUpperCase()}
                    </Text>
                    <Text style={[styles.optionalTag, { color: required ? theme.primary : theme.textMuted }]}>
                      {groupRuleText(group)}
                    </Text>
                  </View>
                  <View style={styles.addOnsGrid}>
                    {group.choices.map((choice) => {
                      const isChecked = chosenOptionIds.includes(choice.id);
                      const disabled = !choice.isAvailable;
                      return (
                        <TouchableOpacity
                          key={choice.id}
                          testID={`option-choice-${choice.id}`}
                          activeOpacity={disabled ? 1 : 0.75}
                          disabled={disabled}
                          onPress={() => handleToggleChoice(group.id, choice.id)}
                          accessibilityRole={single ? 'radio' : 'checkbox'}
                          accessibilityState={{ checked: isChecked, disabled }}
                          style={[
                            styles.addOnItem,
                            {
                              backgroundColor: isChecked ? theme.primaryMuted : theme.surface,
                              borderColor: isChecked ? theme.primary : problem ? theme.error : theme.surfaceBorder,
                              opacity: disabled ? 0.45 : 1,
                            },
                          ]}
                        >
                          <View style={styles.addOnLeft}>
                            <Ionicons
                              name={
                                single
                                  ? isChecked ? 'radio-button-on' : 'radio-button-off'
                                  : isChecked ? 'checkbox' : 'square-outline'
                              }
                              size={18}
                              color={isChecked ? theme.primary : theme.textMuted}
                            />
                            <Text style={[styles.addOnName, { color: theme.textPrimary }]}>
                              {choice.name}
                              {disabled ? ' (sold out)' : ''}
                            </Text>
                          </View>
                          {choice.priceDelta > 0 ? (
                            <Text style={[styles.addOnPrice, { color: theme.primary }]}>+ R {choice.priceDelta.toFixed(2)}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {problem ? (
                    <Text testID={`option-error-${group.id}`} style={{ color: theme.error, fontSize: 12, marginTop: 6, fontWeight: '600' }}>
                      {problem}
                    </Text>
                  ) : null}
                </View>
              );
            })}

            {/* 5b. Add-Ons Checklist */}
            {availableAddOns.length > 0 && (
              <View style={styles.sectionContainer}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                    AVAILABLE ADD-ONS
                  </Text>
                  <Text style={[styles.optionalTag, { color: theme.textMuted }]}>Optional</Text>
                </View>

                <View style={styles.addOnsGrid}>
                  {availableAddOns.map((addOn) => {
                    const isChecked = selectedAddOns.some((a) => a.name === addOn.name);
                    return (
                      <TouchableOpacity
                        key={addOn.name}
                        activeOpacity={0.75}
                        onPress={() => handleToggleAddOn(addOn)}
                        style={[
                          styles.addOnItem,
                          {
                            backgroundColor: isChecked ? theme.primaryMuted : theme.surface,
                            borderColor: isChecked ? theme.primary : theme.surfaceBorder,
                          },
                        ]}
                      >
                        <View style={styles.addOnLeft}>
                          <Ionicons
                            name={isChecked ? 'checkbox' : 'square-outline'}
                            size={18}
                            color={isChecked ? theme.primary : theme.textMuted}
                          />
                          <Text style={[styles.addOnName, { color: theme.textPrimary }]}>{addOn.name}</Text>
                        </View>
                        <Text style={[styles.addOnPrice, { color: theme.primary }]}>
                          + R {addOn.price.toFixed(2)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 6. Special Instructions & Allergies */}
            <View style={styles.sectionContainer}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                  SPECIAL INSTRUCTIONS &amp; ALLERGIES
                </Text>
                <Text style={[styles.optionalTag, { color: theme.textMuted }]}>Optional</Text>
              </View>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="e.g. Nut allergy, dressing on the side, extra crispy..."
                placeholderTextColor={theme.textMuted}
                multiline
                numberOfLines={3}
                style={[
                  styles.notesInput,
                  {
                    backgroundColor: theme.inputBackground,
                    borderColor: theme.inputBorder,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>
          </ScrollView>

          {/* Sticky Footer: Quantity Stepper + Add to Basket CTA */}
          <View style={[styles.stickyFooter, { backgroundColor: theme.surfaceElevated, borderTopColor: theme.surfaceBorder }]}>
            <View style={styles.stepperRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[styles.stepperLabel, { color: theme.textPrimary }]}>
                  {activeDayCount > 1 ? 'Quantity per day' : 'Quantity'}
                </Text>
                <Text testID="quantity-sublabel" style={[styles.stepperSublabel, { color: theme.textSecondary }]}>
                  {activeDayCount > 1
                    ? `${totalPortions} ${totalPortions === 1 ? 'portion' : 'portions'} across ${activeDayCount} days`
                    : 'Per drop-off'}
                </Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  testID="qty-decrement"
                  onPress={handleDecrement}
                  disabled={quantity <= 1}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease quantity"
                  style={[styles.stepButton, { borderColor: theme.surfaceBorder }, quantity <= 1 && styles.stepButtonDisabled]}
                >
                  <Ionicons name="remove" size={18} color={theme.textPrimary} />
                </TouchableOpacity>
                <Text testID="qty-value" style={[styles.quantityValue, { color: theme.textPrimary }]}>{quantity}</Text>
                <TouchableOpacity
                  testID="qty-increment"
                  onPress={handleIncrement}
                  disabled={quantity >= 20}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase quantity"
                  style={[styles.stepButton, { borderColor: theme.surfaceBorder }]}
                >
                  <Ionicons name="add" size={18} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {!optionsOrderable && (
              <Text style={{ color: theme.error, fontSize: 12, textAlign: 'center', marginBottom: 8, fontWeight: '600' }}>
                This meal cannot be ordered right now: one of its required choices is sold out.
              </Text>
            )}
            {showOptionErrors && !optionCheck.ok && optionsOrderable && (
              <Text testID="option-errors-summary" style={{ color: theme.error, fontSize: 12, textAlign: 'center', marginBottom: 8, fontWeight: '600' }}>
                {optionCheck.problems[0]}
              </Text>
            )}
            <TouchableOpacity
              testID="add-to-basket-button"
              activeOpacity={0.85}
              onPress={handleAdd}
              disabled={!optionsOrderable}
              style={[styles.confirmButton, { backgroundColor: optionsOrderable ? theme.primary : theme.buttonDisabled }]}
            >
              <Text style={[styles.confirmButtonText, { color: theme.textInverse }]}>
                {optionGroups.some((g) => g.minChoices > 0) && !optionCheck.ok
                  ? 'Make Your Choices Above'
                  : `Add to Basket · R ${totalCalculated}`}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>

      {/* ═══════════════════════════════════════════════
          POP-UP 1: CUTOFF NOTICE (built from the live delivery calendar)
         ═══════════════════════════════════════════════ */}
      {/* Drawn inside this sheet's own Modal, not as a second Modal on top of it. iOS cannot
          close two stacked Modals at once: it leaves an invisible layer that swallows every
          touch, which looked like the app freezing after adding a meal. */}
      {showCutoffNotice && (
        <View style={[StyleSheet.absoluteFill, styles.cutoffOverlay]} testID="cutoff-notice">
          <View style={[styles.cutoffCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <View style={[styles.cutoffIconCircle, { backgroundColor: theme.errorSurface }]}>
              <Ionicons name="time" size={28} color={theme.error} />
            </View>

            <Text testID="cutoff-notice-title" style={[styles.cutoffTitle, { color: theme.textPrimary }]}>
              {cutoffNoticeCountdown ? `Closes in ${cutoffNoticeCountdown}` : 'Order cutoff'}
            </Text>

            <Text testID="cutoff-notice-message" style={[styles.cutoffMessage, { color: theme.textSecondary }]}>
              {cutoffNoticeOption
                ? `Orders for ${cutoffNoticeOption.fullFormattedDate} must be placed by ${cutoffNoticeOption.cutoffDeadlineFormatted}.`
                : 'There are no open delivery days right now. Please check back later.'}
            </Text>

            {upcomingCutoffs.length > 0 && (
              <View style={[styles.cutoffList, { borderColor: theme.surfaceBorder }]}>
                <View style={styles.cutoffListRow}>
                  <Text style={[styles.cutoffListHead, { color: theme.textMuted }]}>DELIVERY</Text>
                  <Text style={[styles.cutoffListHead, { color: theme.textMuted }]}>ORDER BY</Text>
                </View>
                {upcomingCutoffs.map((d) => {
                  const isCurrent = d.dateString === cutoffNoticeOption?.dateString;
                  const tone = isCurrent ? theme.primary : theme.textSecondary;
                  return (
                    <View key={d.dateString} style={styles.cutoffListRow}>
                      <Text
                        style={[styles.cutoffListDay, { color: isCurrent ? theme.primary : theme.textPrimary }, isCurrent && styles.cutoffListCurrent]}
                        numberOfLines={1}
                      >
                        {d.dayName} {d.dayNumber} {d.monthName}
                      </Text>
                      <Text
                        style={[styles.cutoffListTime, { color: tone }, isCurrent && styles.cutoffListCurrent]}
                        numberOfLines={1}
                      >
                        {shortCutoffLabel(d)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            <Text style={[styles.cutoffFootnote, { color: theme.textMuted }]}>
              Each delivery day closes at 9:00 AM SAST, two working days before. Weekends and public holidays are skipped.
            </Text>

            <TouchableOpacity
              onPress={() => setShowCutoffNotice(false)}
              style={[styles.cutoffBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={[styles.cutoffBtnText, { color: theme.textInverse }]}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ═══════════════════════════════════════════════
          POP-UP 2: POST-ADD 3-CHOICE BOTTOM ACTION MODAL
         ═══════════════════════════════════════════════ */}
      {showPostAddChoice && (
        <View style={[StyleSheet.absoluteFill, styles.postAddOverlay]} testID="post-add-choice">
          <View style={[styles.postAddSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            {/* Same category image shown on the top when the meal is added */}
            <View style={styles.postAddHeroContainer}>
              <RemoteImage uri={heroImageUrl} size="banner" style={styles.postAddHeroImage} />
              <View style={styles.postAddHeroOverlay}>
                <View style={styles.checkCircle}>
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                </View>
                <Text style={styles.postAddHeroBadgeText}>Added to Basket</Text>
              </View>
            </View>

            <View style={styles.postAddHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.postAddTitle, { color: theme.textPrimary }]}>{activeDish.name}</Text>
                <Text testID="post-add-subtitle" style={[styles.postAddSubtitle, { color: theme.textSecondary }]}>
                  {addedDaysCount > 1
                    ? `${addedTotalPortions} portions (${quantity} per day) · ${addedDaysCount} delivery days`
                    : `${addedTotalPortions}x ${addedTotalPortions === 1 ? 'portion' : 'portions'} · Scheduled for ${addedDeliveryDayName}`}
                </Text>
              </View>
            </View>

            <View style={styles.postAddChoicesList}>
              {/* Choice 1: Continue to checkout */}
              <TouchableOpacity
                onPress={() => {
                  setShowPostAddChoice(false);
                  onClose();
                  if (onNavigateToCheckout) onNavigateToCheckout();
                }}
                activeOpacity={0.8}
                style={[styles.choiceBtnPrimary, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.choiceBtnPrimaryText, { color: theme.textInverse }]}>
                  Continue to checkout
                </Text>
                <Ionicons name="arrow-forward" size={16} color={theme.textInverse} />
              </TouchableOpacity>

              {/* Choice 2: Order for a different day */}
              <TouchableOpacity
                onPress={() => {
                  setShowPostAddChoice(false);
                  onClose();
                  if (onOpenDateSelector) onOpenDateSelector();
                }}
                activeOpacity={0.8}
                style={[styles.choiceBtnSecondary, { borderColor: theme.surfaceBorder, backgroundColor: theme.chipBg }]}
              >
                <Ionicons name="calendar-outline" size={16} color={theme.textPrimary} />
                <Text style={[styles.choiceBtnSecondaryText, { color: theme.textPrimary }]}>
                  Order for a different day
                </Text>
              </TouchableOpacity>

              {/* Choice 3: Keep ordering for this day */}
              <TouchableOpacity
                onPress={() => {
                  setShowPostAddChoice(false);
                  onClose();
                }}
                activeOpacity={0.8}
                style={styles.choiceBtnTertiary}
              >
                <Text style={[styles.choiceBtnTertiaryText, { color: theme.textSecondary }]}>
                  Keep ordering for {addedDeliveryDayName}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  backdropTouchArea: {
    flex: 1,
  },
  bottomSheet: {
    height: '93%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 38 : 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  handleBar: {
    width: 44,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  heroImageWrapper: {
    width: '100%',
    height: 200,
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 14,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  floatingCloseBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleSection: {
    marginBottom: 16,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  categoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  categoryBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  tagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  tagBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dishTitle: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: typography.heading,
    lineHeight: 28,
  },
  unitPriceText: {
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  dishDescription: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  dishIngredients: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  divider: {
    height: 1,
    marginBottom: 20,
  },
  sectionContainer: {
    marginBottom: 22,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  optionalTag: {
    fontSize: 11,
  },
  clearActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  weekSwitcherRow: {
    flexDirection: 'row',
    borderRadius: 20,
    borderWidth: 1,
    padding: 3,
    marginBottom: 10,
  },
  weekSwitcherBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekSwitcherBtnActive: {},
  weekSwitcherText: {
    fontSize: 12,
    fontWeight: '700',
  },
  datesPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  weekdayPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayPillText: {
    fontSize: 12,
  },
  boundDateCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 4,
  },
  boundDateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  boundDateTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  boundDateSubtext: {
    fontSize: 11,
    lineHeight: 16,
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
    gap: 2,
  },
  sizeChipTitle: {
    fontSize: 13,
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
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  addOnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    minHeight: 64,
    textAlignVertical: 'top',
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingTop: 12,
    paddingBottom: 4,
  },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepperLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  stepperSublabel: {
    fontSize: 12,
    marginTop: 2,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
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
    borderRadius: 24,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  confirmButtonText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cutoffOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  cutoffCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 10,
  },
  cutoffIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(213, 50, 32, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  cutoffTitle: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: typography.heading,
    marginBottom: 8,
  },
  cutoffMessage: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 14,
  },
  cutoffList: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  cutoffListRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 12,
  },
  cutoffListHead: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  cutoffListDay: {
    fontSize: 13,
    flexShrink: 1,
  },
  cutoffListTime: {
    fontSize: 13,
    flexShrink: 1,
    textAlign: 'right',
  },
  cutoffListCurrent: {
    fontWeight: '700',
  },
  cutoffFootnote: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginBottom: 16,
  },
  selectedCutoffRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
  },
  selectedCutoffText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  cutoffBtn: {
    width: '100%',
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cutoffBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  postAddOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  postAddSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  postAddHeroContainer: {
    width: '100%',
    height: 120,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 14,
    position: 'relative',
  },
  postAddHeroImage: {
    width: '100%',
    height: '100%',
  },
  postAddHeroOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  postAddHeroBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  postAddHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  checkCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAddTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  postAddSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  postAddChoicesList: {
    gap: 10,
  },
  choiceBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 23,
    gap: 8,
  },
  choiceBtnPrimaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  choiceBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    gap: 8,
  },
  choiceBtnSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  choiceBtnTertiary: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  choiceBtnTertiaryText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
