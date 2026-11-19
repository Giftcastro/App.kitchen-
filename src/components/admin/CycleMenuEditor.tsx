/**
 * Admin > Menu > Chef's Choice Cycle (migration v21).
 *
 * Weeks run in the order shown and repeat. Each week has dishes per weekday, grouped by
 * category. Dishes come from one library, so a dish used on several days is edited once.
 *
 * Rules (enforced by the database; shown here in advance):
 * - A week is locked once a Monday it runs on is in the customer calendar: its dishes per day
 *   cannot be added or removed, and it cannot be removed.
 * - Choosing, adding, removing or reordering weeks applies from the first Monday customers
 *   cannot see yet. Weeks customers can see never change.
 * - Dish details (name, prices, description, tags, sold out) can be edited at any time.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useCycleMenu } from '../../context/CycleMenuContext';
import { CycleDish, MenuCategory, Weekday, WEEKDAY_NAMES } from '../../types';
import { chefsChoiceCategories } from '../../utils/chefsChoice';
import { formatMondayLabel, lockMomentFor, visibleMondays } from '../../utils/cycleWeek';
import { formatDateISO, getNowInSAST } from '../../utils/sastTime';
import { RemoteImage } from '../RemoteImage';
import { DietaryTagsModal } from './DietaryTagsModal';
import { DishOptionGroupsPicker } from './DishOptionGroupsPicker';
import { useMenuOptions } from '../../context/MenuOptionsContext';

interface Props {
  onEditCategory: (category: MenuCategory) => void;
  onAddCategory: () => void;
}

const DAY_SHORT: Record<Weekday, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
};

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const formatMoment = (d: Date) =>
  `${SHORT_DAYS[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:00`;

const money = (n?: number) => (n == null ? '' : `R ${n.toFixed(2)}`);

/** Parses a Rand amount; null if not a valid price. */
const parsePrice = (text: string): number | null => {
  const n = Number(text.replace(',', '.').trim());
  return Number.isFinite(n) && n > 0 && n <= 10000 ? Math.round(n * 100) / 100 : null;
};

interface DishForm {
  id: string | null; // null = new dish
  name: string;
  description: string;
  ingredients: string;
  price: string;
  largePrice: string;
  tags: string[];
  isAvailable: boolean;
  /** Option groups (e.g. Bread) customers answer for this dish, in order (v24). */
  optionGroupIds: string[];
  originalOptionGroupIds: string[];
  /** When creating from a day, the new dish is also placed there. */
  placeOn?: { weekId: number; day: Weekday; categoryId: string };
}

export const CycleMenuEditor: React.FC<Props> = ({ onEditCategory, onAddCategory }) => {
  const { theme, isDark } = useTheme();
  const { currentUser } = useAuth();
  const { categories } = useCart();
  const cycle = useCycleMenu();
  const { catalog: optionsCatalog, setDishGroups } = useMenuOptions();
  const linkedGroupIds = (cycleDishId: string) =>
    optionsCatalog.links
      .filter((l) => l.cycleDishId === cycleDishId)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((l) => l.groupId);
  const {
    activeWeeks,
    dishes,
    placements,
    lockedWeeks,
    firstEditableMonday,
    activeDietaryTagNames,
    getWeekIdForDate,
    labelForWeek,
  } = cycle;
  const canEdit = currentUser?.role === 'admin';

  const today = formatDateISO(getNowInSAST());
  const thisWeekId = getWeekIdForDate(today);
  const [selectedWeekId, setSelectedWeekId] = useState<number | null>(thisWeekId);
  const [selectedDay, setSelectedDay] = useState<Weekday>('Monday');
  const [busy, setBusy] = useState(false);

  // Keep a valid week selected as weeks load, are removed or added.
  useEffect(() => {
    if (selectedWeekId == null || !activeWeeks.some((w) => w.id === selectedWeekId)) {
      setSelectedWeekId(thisWeekId ?? activeWeeks[0]?.id ?? null);
    }
  }, [activeWeeks, selectedWeekId, thisWeekId]);

  const selectedWeek = activeWeeks.find((w) => w.id === selectedWeekId) || null;
  const selectedLocked = selectedWeekId != null && lockedWeeks.has(selectedWeekId);

  // Modals
  const [weekForm, setWeekForm] = useState<{ id: number | null; title: string; description: string; copyFrom: number | null } | null>(null);
  const [dishForm, setDishForm] = useState<DishForm | null>(null);
  const [picker, setPicker] = useState<{ categoryId: string; query: string } | null>(null);
  const [isTagsOpen, setIsTagsOpen] = useState(false);

  const allCategories = useMemo(() => chefsChoiceCategories(categories, true), [categories]);
  const dishById = useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const liveDishes = useMemo(() => dishes.filter((d) => !d.isDeleted), [dishes]);
  const usesOf = (dishId: string) => placements.filter((p) => p.dishId === dishId).length;

  const editableFromLabel = formatMondayLabel(firstEditableMonday);
  const lockMoment = useMemo(() => lockMomentFor(firstEditableMonday), [firstEditableMonday]);

  // This week, every week customers can see, then the first one they cannot.
  const timeline = useMemo(() => {
    const mondays = [...visibleMondays(), firstEditableMonday];
    return mondays.map((monday) => ({
      monday,
      weekId: getWeekIdForDate(monday),
      visible: monday < firstEditableMonday,
    }));
  }, [firstEditableMonday, getWeekIdForDate]);

  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await action();
      if (success) Alert.alert('Saved ✓', success);
      return true;
    } catch (e: any) {
      Alert.alert('Not Saved', e?.message || 'The change could not be saved.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  // ---------------- Weeks ----------------

  const confirmSetNext = (weekId: number) => {
    Alert.alert(
      `Run ${labelForWeek(weekId)} from ${editableFromLabel}?`,
      `${editableFromLabel} is the first Monday customers cannot see yet. The rotation carries on in order after it. ` +
        'Weeks customers can already see stay exactly as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: () => run(() => cycle.setNextWeek(weekId), `${labelForWeek(weekId)} runs from ${editableFromLabel}.`),
        },
      ]
    );
  };

  const confirmRemove = (weekId: number) => {
    const week = activeWeeks.find((w) => w.id === weekId);
    if (lockedWeeks.has(weekId)) {
      Alert.alert(
        'Week Is Showing to Customers',
        `${labelForWeek(weekId)} is in the customer calendar, so it cannot be removed until it is no longer showing.`
      );
      return;
    }
    if (activeWeeks.length <= 1) {
      Alert.alert('Cannot Remove', 'The cycle needs at least one week.');
      return;
    }
    Alert.alert(
      `Remove ${labelForWeek(weekId)}${week ? ` "${week.title}"` : ''}?`,
      `From ${editableFromLabel} the rotation skips it and carries on with the next week. Its dishes stay in the library.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove Week', style: 'destructive', onPress: () => run(() => cycle.removeWeek(weekId), 'The week was removed.') },
      ]
    );
  };

  const saveWeekForm = async () => {
    if (!weekForm) return;
    const title = weekForm.title.trim();
    if (!title) return Alert.alert('Title Needed', 'Give the week a title, e.g. "Coastal Harvest".');
    if (title.length > 80) return Alert.alert('Title Too Long', 'Keep the title to 80 characters or fewer.');
    if (weekForm.description.length > 300) return Alert.alert('Description Too Long', 'Keep it to 300 characters or fewer.');
    const ok = await run(async () => {
      if (weekForm.id == null) {
        const id = await cycle.addWeek(title, weekForm.description.trim(), weekForm.copyFrom ?? undefined);
        setSelectedWeekId(id);
      } else {
        await cycle.updateWeekDetails(weekForm.id, title, weekForm.description.trim());
      }
    });
    if (ok) setWeekForm(null);
  };

  // ---------------- Dishes per day ----------------

  const dayPlacements = (categoryId: string) =>
    placements
      .filter((p) => p.weekId === selectedWeekId && p.dayName === selectedDay && p.categoryId === categoryId)
      .filter((p) => !dishById.get(p.dishId)?.isDeleted)
      .sort((a, b) => a.displayOrder - b.displayOrder);

  const lockedNotice = () =>
    Alert.alert(
      'Week Is Showing to Customers',
      `${labelForWeek(selectedWeekId)} is in the customer calendar, so dishes cannot be added to or removed from its days. ` +
        'You can still edit a dish (name, price, sold out) from its card.'
    );

  const openPicker = (categoryId: string) => {
    if (selectedLocked) return lockedNotice();
    setPicker({ categoryId, query: '' });
  };

  const placeExisting = async (dish: CycleDish) => {
    if (!picker || selectedWeekId == null) return;
    const ok = await run(() => cycle.placeDish(selectedWeekId, selectedDay, picker.categoryId, dish.id));
    if (ok) setPicker(null);
  };

  const confirmRemovePlacement = (placementId: string, dishName: string) => {
    if (selectedLocked) return lockedNotice();
    Alert.alert(`Take "${dishName}" off ${selectedDay}?`, 'The dish stays in the library for other days.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take Off', style: 'destructive', onPress: () => run(() => cycle.removePlacement(placementId)) },
    ]);
  };

  // ---------------- Dish editor ----------------

  const openDish = (dish: CycleDish | null, placeOn?: DishForm['placeOn']) =>
    setDishForm(
      dish
        ? {
            id: dish.id,
            name: dish.name,
            description: dish.description,
            ingredients: dish.ingredients,
            price: dish.priceRegular.toFixed(2),
            largePrice: dish.priceLarge != null ? dish.priceLarge.toFixed(2) : '',
            tags: dish.dietaryTags,
            isAvailable: dish.isAvailable,
            optionGroupIds: linkedGroupIds(dish.id),
            originalOptionGroupIds: linkedGroupIds(dish.id),
          }
        : {
            id: null,
            name: '',
            description: '',
            ingredients: '',
            price: '85.00',
            largePrice: '',
            tags: [],
            isAvailable: true,
            optionGroupIds: [],
            originalOptionGroupIds: [],
            placeOn,
          }
    );

  const saveDish = async () => {
    if (!dishForm) return;
    const name = dishForm.name.trim();
    if (!name) return Alert.alert('Name Needed', 'Enter the dish name.');
    if (name.length > 120) return Alert.alert('Name Too Long', 'Keep the name to 120 characters or fewer.');
    const price = parsePrice(dishForm.price);
    if (price == null) return Alert.alert('Invalid Price', 'Enter a price in Rand above R0, e.g. 85.00.');
    let largePrice: number | undefined;
    if (dishForm.largePrice.trim()) {
      const parsed = parsePrice(dishForm.largePrice);
      if (parsed == null) return Alert.alert('Invalid Large Price', 'Enter a Rand amount above R0, or leave it empty for no large size.');
      if (parsed < price) return Alert.alert('Check the Large Price', 'The large price is lower than the regular price.');
      largePrice = parsed;
    }
    if (dishForm.description.length > 1000 || dishForm.ingredients.length > 1000) {
      return Alert.alert('Too Long', 'Keep the description and ingredients to 1000 characters each.');
    }
    const input = {
      name,
      description: dishForm.description,
      ingredients: dishForm.ingredients,
      dietaryTags: dishForm.tags,
      priceRegular: price,
      priceLarge: largePrice,
      isAvailable: dishForm.isAvailable,
    };
    const ok = await run(async () => {
      let dishId = dishForm.id;
      if (dishForm.id) {
        await cycle.updateDish(dishForm.id, input);
      } else {
        const created = await cycle.addDish(input);
        dishId = created.id;
        if (dishForm.placeOn) {
          const { weekId, day, categoryId } = dishForm.placeOn;
          await cycle.placeDish(weekId, day, categoryId, created.id);
        }
      }
      if (dishId && dishForm.optionGroupIds.join('|') !== dishForm.originalOptionGroupIds.join('|')) {
        await setDishGroups({ cycleDishId: dishId }, dishForm.optionGroupIds);
      }
    });
    if (ok) {
      setDishForm(null);
      setPicker(null);
    }
  };

  const confirmDeleteDish = () => {
    if (!dishForm?.id) return;
    const uses = usesOf(dishForm.id);
    Alert.alert(
      `Delete "${dishForm.name}"?`,
      `It disappears from the menu${uses > 0 ? ` and from the ${uses} day${uses === 1 ? '' : 's'} it is on` : ''}. ` +
        'Orders already placed keep it. To pause it instead, switch off "In Stock".',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Dish',
          style: 'destructive',
          onPress: async () => {
            const id = dishForm.id as string;
            if (await run(() => cycle.deleteDish(id))) setDishForm(null);
          },
        },
      ]
    );
  };

  // ---------------- Render helpers ----------------

  const pill = (label: string, color: string, bg: string, icon?: keyof typeof Ionicons.glyphMap) => (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={10} color={color} /> : null}
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );

  const iconBtn = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    opts: { color?: string; disabled?: boolean } = {}
  ) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy || opts.disabled}
      style={[styles.iconBtn, { borderColor: theme.surfaceBorder, opacity: busy || opts.disabled ? 0.4 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={14} color={opts.color || theme.primary} />
    </TouchableOpacity>
  );

  const modalShell = (visible: boolean, onClose: () => void, title: string, sub: string, body: React.ReactNode, footer: React.ReactNode) => (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <BlurView intensity={Platform.OS === 'ios' ? 60 : 95} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]} />
        <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{title}</Text>
              {sub ? <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>{sub}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
            {body}
          </ScrollView>
          {footer}
        </View>
      </View>
    </Modal>
  );

  const field = (label: string, value: string, onChange: (t: string) => void, opts: { multiline?: boolean; placeholder?: string; numeric?: boolean; max?: number } = {}) => (
    <View style={{ gap: 4 }}>
      <Text style={[styles.inputLabel, { color: theme.brandGold }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline={opts.multiline}
        placeholder={opts.placeholder}
        placeholderTextColor={theme.textMuted}
        keyboardType={opts.numeric ? 'decimal-pad' : 'default'}
        maxLength={opts.max}
        style={[
          opts.multiline ? styles.multiline : styles.input,
          { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
        ]}
      />
    </View>
  );

  const footerButtons = (saveLabel: string, onSave: () => void, onCancel: () => void) => (
    <View style={styles.footer}>
      <TouchableOpacity onPress={onCancel} style={[styles.cancelBtn, { borderColor: theme.surfaceBorder }]}>
        <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onSave} disabled={busy} style={[styles.saveBtn, { backgroundColor: theme.primary, opacity: busy ? 0.6 : 1 }]}>
        <Text style={{ color: theme.onPrimary, fontWeight: '800' }}>{busy ? 'Saving…' : saveLabel}</Text>
      </TouchableOpacity>
    </View>
  );

  if (!cycle.isLoaded && activeWeeks.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="hourglass-outline" size={32} color={theme.textMuted} />
        <Text style={{ color: theme.textMuted, textAlign: 'center' }}>Loading the Chef&apos;s Choice cycle…</Text>
      </View>
    );
  }
  if (activeWeeks.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="alert-circle-outline" size={32} color={theme.textMuted} />
        <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
          No cycle weeks found. The database needs migration v21 before the cycle can be edited.
        </Text>
      </View>
    );
  }

  const tagOptions = Array.from(new Set([...activeDietaryTagNames, ...(dishForm?.tags || [])]));
  const pickerCategory = allCategories.find((c) => c.id === picker?.categoryId);
  const pickerResults = picker
    ? liveDishes
        .filter((d) => !picker.query.trim() || d.name.toLowerCase().includes(picker.query.trim().toLowerCase()))
        .slice(0, 60)
    : [];
  const alreadyPlaced = new Set(picker ? dayPlacements(picker.categoryId).map((p) => p.dishId) : []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Rules at a glance */}
      <View style={[styles.card, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Ionicons name="sync-circle" size={20} color={theme.brandGold} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
              This week: {labelForWeek(thisWeekId)} of {activeWeeks.length}
            </Text>
            <Text style={[styles.body, { color: theme.textSecondary }]}>
              Weeks run in the order below and repeat. A week is locked once it shows in the customer calendar.
              Changes to the order start on <Text style={{ fontWeight: '800' }}>{editableFromLabel}</Text>
              {lockMoment ? (
                <>, and can be made until <Text style={{ fontWeight: '800' }}>{formatMoment(lockMoment)}</Text>, when that week appears to customers.</>
              ) : (
                '.'
              )}{' '}
              Dish details such as price can be edited at any time.
            </Text>
          </View>
        </View>
      </View>

      {/* Coming up */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Coming Up</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {timeline.map((t) => (
            <TouchableOpacity
              key={t.monday}
              onPress={() => t.weekId != null && setSelectedWeekId(t.weekId)}
              style={[
                styles.timelineStep,
                t.visible
                  ? { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }
                  : { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ]}
            >
              <Text style={[styles.timelineDate, { color: theme.textSecondary }]}>{formatMondayLabel(t.monday)}</Text>
              <Text style={[styles.timelineWeek, { color: theme.textPrimary }]}>{labelForWeek(t.weekId)}</Text>
              {t.visible
                ? pill('Showing', theme.textSecondary, theme.surfaceHighlight, 'lock-closed')
                : pill('Editable', theme.primary, theme.surface, 'create-outline')}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Weeks */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Weeks ({activeWeeks.length})</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity onPress={() => setIsTagsOpen(true)} style={[styles.smallBtn, { borderColor: theme.surfaceBorder }]}>
              <Ionicons name="pricetags-outline" size={13} color={theme.primary} />
              <Text style={[styles.smallBtnText, { color: theme.primary }]}>Tags</Text>
            </TouchableOpacity>
            {canEdit && (
              <TouchableOpacity
                onPress={() => setWeekForm({ id: null, title: '', description: '', copyFrom: null })}
                style={[styles.smallBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              >
                <Ionicons name="add" size={14} color={theme.onPrimary} />
                <Text style={[styles.smallBtnText, { color: theme.onPrimary }]}>Add Week</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {activeWeeks.map((w, index) => {
          const isSelected = w.id === selectedWeekId;
          const isLocked = lockedWeeks.has(w.id);
          const runsNext = getWeekIdForDate(firstEditableMonday) === w.id;
          return (
            <TouchableOpacity
              key={w.id}
              activeOpacity={0.85}
              onPress={() => setSelectedWeekId(w.id)}
              style={[
                styles.weekRow,
                { borderColor: isSelected ? theme.primary : theme.surfaceBorder, backgroundColor: isSelected ? theme.primaryMuted : theme.background },
              ]}
              accessibilityState={{ selected: isSelected }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.weekTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                  Week {index + 1} · {w.title}
                </Text>
                <View style={styles.pillRow}>
                  {w.id === thisWeekId && pill('This week', '#43A047', 'rgba(67, 160, 71, 0.15)')}
                  {isLocked
                    ? pill('Showing to customers', theme.textSecondary, theme.chipBg, 'lock-closed')
                    : pill('Editable', theme.primary, theme.surface, 'create-outline')}
                  {runsNext && pill(`Runs ${editableFromLabel}`, theme.brandGold, theme.chipBg, 'calendar-outline')}
                </View>
              </View>
              {canEdit && (
                <View style={styles.weekActions}>
                  {iconBtn('arrow-up', `Move ${w.title} earlier`, () => run(() => cycle.moveWeek(w.id, -1)), { disabled: index === 0 })}
                  {iconBtn('arrow-down', `Move ${w.title} later`, () => run(() => cycle.moveWeek(w.id, 1)), {
                    disabled: index === activeWeeks.length - 1,
                  })}
                  {iconBtn('play-forward-outline', `Run ${w.title} from ${editableFromLabel}`, () => confirmSetNext(w.id), { disabled: runsNext })}
                  {iconBtn('pencil', `Rename ${w.title}`, () => setWeekForm({ id: w.id, title: w.title, description: w.description, copyFrom: null }))}
                  {iconBtn('trash-outline', `Remove ${w.title}`, () => confirmRemove(w.id), { color: theme.error, disabled: isLocked })}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Selected week: dishes per day */}
      {selectedWeek && (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                {labelForWeek(selectedWeek.id)}: {selectedWeek.title}
              </Text>
              {selectedWeek.description ? (
                <Text style={[styles.body, { color: theme.textSecondary }]}>{selectedWeek.description}</Text>
              ) : null}
            </View>
            {canEdit && (
              <TouchableOpacity onPress={onAddCategory} style={[styles.smallBtn, { borderColor: theme.brandGold }]}>
                <Ionicons name="add" size={13} color={theme.brandGold} />
                <Text style={[styles.smallBtnText, { color: theme.brandGold }]}>New Category</Text>
              </TouchableOpacity>
            )}
          </View>

          {selectedLocked && (
            <View style={[styles.notice, { backgroundColor: theme.goldWarningSurface, borderColor: theme.goldWarningBorder }]}>
              <Ionicons name="lock-closed" size={14} color={theme.goldWarning} />
              <Text style={[styles.body, { flex: 1, color: theme.textPrimary }]}>
                Customers can already see this week, so dishes cannot be added to or taken off its days. You can still
                edit any dish (name, price, sold out).
              </Text>
            </View>
          )}

          <View style={styles.dayTabs}>
            {WEEKDAY_NAMES.map((day) => {
              const count = placements.filter(
                (p) => p.weekId === selectedWeek.id && p.dayName === day && !dishById.get(p.dishId)?.isDeleted
              ).length;
              const isSel = day === selectedDay;
              return (
                <TouchableOpacity
                  key={day}
                  onPress={() => setSelectedDay(day)}
                  style={[styles.dayTab, isSel ? { backgroundColor: theme.primary } : { backgroundColor: theme.chipBg }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSel }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: isSel ? theme.onPrimary : theme.textPrimary }}>
                    {DAY_SHORT[day]}
                  </Text>
                  <Text style={{ fontSize: 10, color: isSel ? theme.onPrimary : theme.textSecondary }}>{count} dishes</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {allCategories.map((cat) => {
            const items = dayPlacements(cat.id);
            return (
              <View key={cat.id} style={[styles.categoryBlock, { borderColor: theme.surfaceBorder }]}>
                <View style={styles.categoryHeader}>
                  <RemoteImage uri={cat.heroImage} size="thumb" style={styles.categoryThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.categoryName, { color: theme.textPrimary }]} numberOfLines={1}>
                      {cat.name}
                    </Text>
                    {cat.isActive === false && (
                      <Text style={{ fontSize: 10.5, color: theme.error }}>Hidden from customers</Text>
                    )}
                  </View>
                  {canEdit && iconBtn('image-outline', `Edit ${cat.name}`, () => onEditCategory(cat))}
                  {canEdit &&
                    iconBtn('add', `Add a dish to ${cat.name} on ${selectedDay}`, () => openPicker(cat.id), {
                      disabled: selectedLocked,
                    })}
                </View>

                {items.length === 0 ? (
                  <Text style={{ fontSize: 11.5, color: theme.textMuted, paddingVertical: 4 }}>
                    Nothing in this category on {selectedDay}.
                  </Text>
                ) : (
                  items.map((p) => {
                    const dish = dishById.get(p.dishId);
                    if (!dish) return null;
                    return (
                      <View key={p.id} style={[styles.dishRow, { backgroundColor: theme.background, borderColor: theme.surfaceBorder }]}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={[styles.dishName, { color: theme.textPrimary }]}>{dish.name}</Text>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary }}>
                            {money(dish.priceRegular)}
                            {dish.priceLarge != null ? ` · Large ${money(dish.priceLarge)}` : ''}
                          </Text>
                          <View style={styles.pillRow}>
                            {!dish.isAvailable && pill('Sold out', '#EF4444', 'rgba(239, 68, 68, 0.12)')}
                            {dish.dietaryTags.map((t) => (
                              <React.Fragment key={t}>{pill(t, theme.tagText, theme.tagBackground)}</React.Fragment>
                            ))}
                            {usesOf(dish.id) > 1 && pill(`On ${usesOf(dish.id)} days`, theme.textSecondary, theme.chipBg)}
                          </View>
                        </View>
                        {canEdit && (
                          <View style={{ gap: 6 }}>
                            {iconBtn('pencil', `Edit ${dish.name}`, () => openDish(dish))}
                            {iconBtn('remove-circle-outline', `Take ${dish.name} off ${selectedDay}`, () => confirmRemovePlacement(p.id, dish.name), {
                              color: theme.error,
                              disabled: selectedLocked,
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Add / rename week */}
      {modalShell(
        !!weekForm,
        () => setWeekForm(null),
        weekForm?.id == null ? 'Add a Week' : 'Rename Week',
        weekForm?.id == null
          ? `It joins the end of the rotation. Changes to the order apply from ${editableFromLabel}.`
          : 'The title and description can be changed at any time.',
        weekForm && (
          <>
            {field('Title', weekForm.title, (title) => setWeekForm({ ...weekForm, title }), { placeholder: 'e.g. Coastal Harvest', max: 80 })}
            {field('Description', weekForm.description, (description) => setWeekForm({ ...weekForm, description }), { multiline: true, max: 300 })}
            {weekForm.id == null && (
              <View style={{ gap: 6 }}>
                <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Start with dishes from</Text>
                <View style={styles.pillRow}>
                  {[null, ...activeWeeks.map((w) => w.id)].map((id) => {
                    const isSel = weekForm.copyFrom === id;
                    return (
                      <TouchableOpacity
                        key={String(id)}
                        onPress={() => setWeekForm({ ...weekForm, copyFrom: id })}
                        style={[styles.choice, isSel ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.surfaceBorder }]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: isSel ? theme.onPrimary : theme.textPrimary }}>
                          {id == null ? 'Empty week' : labelForWeek(id)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </>
        ),
        footerButtons(weekForm?.id == null ? 'Add Week' : 'Save', saveWeekForm, () => setWeekForm(null))
      )}

      {/* Pick a dish for the day */}
      {modalShell(
        !!picker,
        () => setPicker(null),
        `Add to ${pickerCategory?.name || 'category'}`,
        `${labelForWeek(selectedWeekId)}, ${selectedDay}. Pick a dish from the library or create a new one.`,
        picker && (
          <>
            <TouchableOpacity
              onPress={() =>
                selectedWeekId != null &&
                openDish(null, { weekId: selectedWeekId, day: selectedDay, categoryId: picker.categoryId })
              }
              style={[styles.createRow, { borderColor: theme.brandGold }]}
            >
              <Ionicons name="add-circle-outline" size={18} color={theme.brandGold} />
              <Text style={{ fontWeight: '800', color: theme.brandGold }}>Create a new dish</Text>
            </TouchableOpacity>
            <TextInput
              value={picker.query}
              onChangeText={(query) => setPicker({ ...picker, query })}
              placeholder="Search the dish library…"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
            />
            {pickerResults.map((d) => {
              const placed = alreadyPlaced.has(d.id);
              return (
                <TouchableOpacity
                  key={d.id}
                  disabled={placed || busy}
                  onPress={() => placeExisting(d)}
                  style={[styles.dishRow, { borderColor: theme.surfaceBorder, backgroundColor: theme.surface, opacity: placed ? 0.5 : 1 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.dishName, { color: theme.textPrimary }]}>{d.name}</Text>
                    <Text style={{ fontSize: 11.5, color: theme.textSecondary }}>
                      {money(d.priceRegular)}
                      {d.isAvailable ? '' : ' · Sold out'}
                      {placed ? ' · Already on this day' : ` · On ${usesOf(d.id)} day${usesOf(d.id) === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                  {!placed && <Ionicons name="add" size={18} color={theme.primary} />}
                </TouchableOpacity>
              );
            })}
            {pickerResults.length === 0 && (
              <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center' }}>No dishes match.</Text>
            )}
          </>
        ),
        <TouchableOpacity onPress={() => setPicker(null)} style={styles.closeLink}>
          <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Close</Text>
        </TouchableOpacity>
      )}

      {/* Dish editor */}
      {modalShell(
        !!dishForm,
        () => setDishForm(null),
        dishForm?.id ? 'Edit Dish' : 'New Dish',
        dishForm?.id && usesOf(dishForm.id) > 1
          ? `This dish is on ${usesOf(dishForm.id)} days. Changes apply to all of them, and to orders placed from now on.`
          : 'Changes apply to orders placed from now on. Orders already placed keep their price.',
        dishForm && (
          <>
            {field('Dish name', dishForm.name, (name) => setDishForm({ ...dishForm, name }), { placeholder: 'e.g. Butter Chicken Curry', max: 120 })}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>{field('Price (R)', dishForm.price, (price) => setDishForm({ ...dishForm, price }), { numeric: true, placeholder: '85.00' })}</View>
              <View style={{ flex: 1 }}>
                {field('Large price (optional)', dishForm.largePrice, (largePrice) => setDishForm({ ...dishForm, largePrice }), { numeric: true, placeholder: 'None' })}
              </View>
            </View>
            {field('Description', dishForm.description, (description) => setDishForm({ ...dishForm, description }), { multiline: true, max: 1000 })}
            {field('Ingredients', dishForm.ingredients, (ingredients) => setDishForm({ ...dishForm, ingredients }), { multiline: true, max: 1000 })}
            <View style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Dietary tags</Text>
                <TouchableOpacity onPress={() => setIsTagsOpen(true)}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary }}>Edit list</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.pillRow}>
                {tagOptions.map((tag) => {
                  const on = dishForm.tags.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      onPress={() =>
                        setDishForm({ ...dishForm, tags: on ? dishForm.tags.filter((t) => t !== tag) : [...dishForm.tags, tag] })
                      }
                      style={[styles.choice, on ? { backgroundColor: theme.primary, borderColor: theme.primary } : { borderColor: theme.surfaceBorder }]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: on ? theme.onPrimary : theme.textPrimary }}>
                        {on ? '✓ ' : ''}
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Customer choices (e.g. bread)</Text>
              <DishOptionGroupsPicker
                value={dishForm.optionGroupIds}
                onChange={(optionGroupIds) => setDishForm({ ...dishForm, optionGroupIds })}
              />
            </View>
            <View style={[styles.switchRow, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: theme.textPrimary }}>In stock</Text>
                <Text style={{ fontSize: 11.5, color: theme.textSecondary }}>Off hides it from customers on every day it is on.</Text>
              </View>
              <Switch
                value={dishForm.isAvailable}
                onValueChange={(isAvailable) => setDishForm({ ...dishForm, isAvailable })}
                trackColor={{ false: 'rgba(150, 150, 150, 0.3)', true: theme.primary }}
              />
            </View>
            {dishForm.id && (
              <TouchableOpacity onPress={confirmDeleteDish} style={[styles.deleteBtn, { borderColor: theme.errorBorder, backgroundColor: theme.errorSurface }]}>
                <Ionicons name="trash-outline" size={14} color={theme.error} />
                <Text style={{ color: theme.error, fontWeight: '700', fontSize: 12 }}>Delete dish</Text>
              </TouchableOpacity>
            )}
          </>
        ),
        footerButtons(dishForm?.id ? 'Save Dish' : dishForm?.placeOn ? 'Create and Add' : 'Create Dish', saveDish, () => setDishForm(null))
      )}

      <DietaryTagsModal visible={isTagsOpen} onClose={() => setIsTagsOpen(false)} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 48 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  cardTitle: { fontSize: 14, fontWeight: '800' },
  body: { fontSize: 12, lineHeight: 17 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  pillText: { fontSize: 10, fontWeight: '800' },
  timelineStep: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4, minWidth: 110 },
  timelineDate: { fontSize: 11, fontWeight: '600' },
  timelineWeek: { fontSize: 13, fontWeight: '800' },
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, height: 32 },
  smallBtnText: { fontSize: 11.5, fontWeight: '800' },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, flexWrap: 'wrap' },
  weekTitle: { fontSize: 13, fontWeight: '800' },
  weekActions: { flexDirection: 'row', gap: 6 },
  iconBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderWidth: 1, borderRadius: 10, padding: 10 },
  dayTabs: { flexDirection: 'row', gap: 6 },
  dayTab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
  categoryBlock: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryThumb: { width: 36, height: 36, borderRadius: 8, overflow: 'hidden' },
  categoryName: { fontSize: 12.5, fontWeight: '800' },
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, padding: 10 },
  dishName: { fontSize: 13, fontWeight: '700' },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 460, maxHeight: '90%', borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  modalHeader: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  inputLabel: { fontSize: 11.5, fontWeight: '800' },
  input: { height: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 13 },
  multiline: { minHeight: 64, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, textAlignVertical: 'top' },
  choice: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, padding: 10 },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingVertical: 10 },
  createRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, padding: 12 },
  footer: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  saveBtn: { flex: 2, alignItems: 'center', paddingVertical: 12, borderRadius: 10 },
  closeLink: { alignItems: 'center', paddingVertical: 10 },
});
