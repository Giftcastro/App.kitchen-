import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { MenuItem, MenuCategory, CycleWeekPlan, CycleDayPlan } from '../../types';
import { EIGHT_WEEK_CYCLE_DATA, INITIAL_CYCLE_WEEKS, getCategoryHeroImage } from '../../data/mockData';

export const AdminMenuTab: React.FC = () => {
  const { theme } = useTheme();
  const { menuItems, categories, activeCycleWeekNumber, setActiveCycleWeek } = useCart();

  // Sub-tab: 'static' | 'cycle'
  const [activeSubTab, setActiveSubTab] = useState<'static' | 'cycle'>('static');

  // Static Menu states
  const [localItems, setLocalItems] = useState<MenuItem[]>(menuItems);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Editing modal (NAME and PRICE ONLY)
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editPrice, setEditPrice] = useState<string>('');

  // 8-Week Cycle scheduling states
  const [browsingWeekNumber, setBrowsingWeekNumber] = useState<number>(activeCycleWeekNumber || 1);
  const [scheduledAdvanceWeek, setScheduledAdvanceWeek] = useState<number | null>(null);

  // Filtered static menu items
  const filteredItems = useMemo(() => {
    return localItems.filter((item) => {
      if (item.menuType !== 'standard') return false;
      const matchCat = selectedCategory === 'all' || item.categoryId === selectedCategory;
      const matchQuery =
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [localItems, selectedCategory, searchQuery]);

  // Open Edit Modal
  const handleOpenEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditPrice(item.price.toFixed(2));
  };

  // Save Edit (ONLY Name & Price)
  const handleSaveEdit = () => {
    if (!editingItem) return;
    if (!editName.trim()) {
      Alert.alert('Invalid Name', 'Item name cannot be empty.');
      return;
    }
    const parsedPrice = parseFloat(editPrice);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid price in Rand.');
      return;
    }

    setLocalItems((prev) =>
      prev.map((i) =>
        i.id === editingItem.id
          ? {
              ...i,
              name: editName.trim(),
              price: parsedPrice,
              prices: {
                standard: parsedPrice,
                large: i.prices?.large ? parsedPrice + 20 : undefined,
              },
            }
          : i
      )
    );

    setEditingItem(null);
    Alert.alert('Menu Updated', `Item "${editName.trim()}" price set to R ${parsedPrice.toFixed(2)}.`);
  };

  // Toggle availability
  const handleToggleAvailability = (item: MenuItem) => {
    setLocalItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !i.isAvailable } : i))
    );
  };

  // Schedule Cycle Week (+2 Weeks in Advance)
  const handleScheduleAdvanceWeek = (weekNum: number) => {
    Alert.alert(
      `Schedule Week ${weekNum} for +2 Weeks?`,
      `Notice: Current customer pre-orders for this week (Week ${activeCycleWeekNumber}) and next week (Week ${((activeCycleWeekNumber % 8) + 1)}) remain protected.\n\nIn 2 weeks, the rotation sequence will play:\nWeek ${activeCycleWeekNumber} → Week ${((activeCycleWeekNumber % 8) + 1)} → Week ${weekNum} → Week ${((weekNum % 8) + 1)}... then return to full 1-8 cycle.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Confirm Schedule (Week ${weekNum})`,
          style: 'default',
          onPress: () => {
            setScheduledAdvanceWeek(weekNum);
            Alert.alert(
              'Cycle Scheduled ✓',
              `Week ${weekNum} has been scheduled to take effect in 2 weeks. Pre-orders for this week and next week remain protected.`
            );
          },
        },
      ]
    );
  };

  // Currently browsed cycle week plan
  const browsedCyclePlan = useMemo(() => {
    return EIGHT_WEEK_CYCLE_DATA.find((p: CycleWeekPlan) => p.week === browsingWeekNumber) || EIGHT_WEEK_CYCLE_DATA[0];
  }, [browsingWeekNumber]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* 1. Top Sub-Tab Switcher */}
      <View style={styles.topSwitcher}>
        <View style={[styles.segmentTrack, { backgroundColor: theme.chipBg }]}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActiveSubTab('static')}
            style={[
              styles.segmentBtn,
              activeSubTab === 'static' && [styles.segmentBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Ionicons
              name="restaurant-outline"
              size={14}
              color={activeSubTab === 'static' ? theme.textInverse : theme.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: activeSubTab === 'static' ? theme.textInverse : theme.textSecondary },
              ]}
            >
              Static Menu ({filteredItems.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setActiveSubTab('cycle')}
            style={[
              styles.segmentBtn,
              activeSubTab === 'cycle' && [styles.segmentBtnActive, { backgroundColor: theme.primary }],
            ]}
          >
            <Ionicons
              name="repeat-outline"
              size={14}
              color={activeSubTab === 'cycle' ? theme.textInverse : theme.textSecondary}
            />
            <Text
              style={[
                styles.segmentText,
                { color: activeSubTab === 'cycle' ? theme.textInverse : theme.textSecondary },
              ]}
            >
              8-Week Cycle (Advance Cutoff)
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Sub-Tab 1: Static Menu */}
      {activeSubTab === 'static' ? (
        <View style={{ flex: 1 }}>
          {/* Search Input */}
          <View style={styles.searchWrapper}>
            <View style={[styles.searchBar, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <Ionicons name="search" size={16} color={theme.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search static inventory dishes..."
                placeholderTextColor={theme.textMuted}
                style={[styles.searchInput, { color: theme.textPrimary }]}
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Category Filter Pills */}
          <View style={styles.categoriesRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                onPress={() => setSelectedCategory('all')}
                style={[
                  styles.categoryPill,
                  selectedCategory === 'all'
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: selectedCategory === 'all' ? theme.textInverse : theme.textPrimary }}>
                  All Categories
                </Text>
              </TouchableOpacity>
              {categories.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setSelectedCategory(cat.id)}
                  style={[
                    styles.categoryPill,
                    selectedCategory === cat.id
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: selectedCategory === cat.id ? theme.textInverse : theme.textPrimary }}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Static Dishes List */}
          <FlatList
            data={filteredItems}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContainer}
            renderItem={({ item }) => {
              const isAvailable = item.isAvailable !== false;
              return (
                <View style={[styles.dishCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                  <Image
                    source={{ uri: getCategoryHeroImage(item.categoryId, item.categoryName) }}
                    style={styles.dishThumbnail}
                  />
                  <View style={styles.dishInfo}>
                    <View style={styles.dishTopRow}>
                      <Text style={[styles.dishName, { color: theme.textPrimary }]}>{item.name}</Text>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleToggleAvailability(item)}
                        style={[
                          styles.availChip,
                          { backgroundColor: isAvailable ? 'rgba(67, 160, 71, 0.15)' : 'rgba(239, 68, 68, 0.15)' },
                        ]}
                      >
                        <Text style={{ fontSize: 10, fontWeight: '800', color: isAvailable ? '#43A047' : '#EF4444' }}>
                          {isAvailable ? 'In Stock' : 'Sold Out'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.dishCategoryTag, { color: theme.brandGold }]}>
                      {item.categoryName || 'Standard Menu'}
                    </Text>

                    <Text style={[styles.dishDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                      {item.description}
                    </Text>

                    <View style={styles.dishBottomRow}>
                      <Text style={[styles.dishPrice, { color: theme.primary }]}>
                        R {item.price.toFixed(2)}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleOpenEdit(item)}
                        style={[styles.editBtn, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}
                      >
                        <Ionicons name="pencil" size={12} color={theme.primary} />
                        <Text style={[styles.editBtnText, { color: theme.primary }]}>Edit Name & Price</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            }}
          />
        </View>
      ) : (
        /* 3. Sub-Tab 2: 8-Week Cycling Menu (Advance Scheduling) */
        <ScrollView contentContainerStyle={styles.cycleContainer}>
          {/* Locked Notice Banner */}
          <View style={[styles.cycleNoticeBanner, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
            <Ionicons name="lock-closed" size={18} color={theme.brandGold} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.cycleNoticeTitle, { color: theme.textPrimary }]}>
                8-Week Cycling Menu is Locked
              </Text>
              <Text style={[styles.cycleNoticeDesc, { color: theme.textSecondary }]}>
                Items and prices are curated and locked. Admins can schedule rotation weeks up to 2 weeks in advance to protect current pre-orders.
              </Text>
            </View>
          </View>

          {/* Active vs Advance Sequence Timeline */}
          <View style={[styles.timelineCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.timelineHeading, { color: theme.textPrimary }]}>
              Active Rotation & Progression
            </Text>

            <View style={styles.timelineFlow}>
              <View style={[styles.timelineStep, { backgroundColor: theme.primary }]}>
                <Text style={styles.timelineStepText}>Week {activeCycleWeekNumber}</Text>
                <Text style={styles.timelineStepSub}>Active Now</Text>
              </View>
              <Ionicons name="arrow-forward" size={14} color={theme.textMuted} />
              <View style={[styles.timelineStep, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder, borderWidth: 1 }]}>
                <Text style={[styles.timelineStepText, { color: theme.textPrimary }]}>
                  Week {((activeCycleWeekNumber % 8) + 1)}
                </Text>
                <Text style={[styles.timelineStepSub, { color: theme.textSecondary }]}>Next Week</Text>
              </View>
              <Ionicons name="arrow-forward" size={14} color={theme.textMuted} />
              <View style={[styles.timelineStep, { backgroundColor: theme.brandGold }]}>
                <Text style={[styles.timelineStepText, { color: theme.onBrandGold }]}>
                  Week {scheduledAdvanceWeek || (((activeCycleWeekNumber + 1) % 8) + 1)}
                </Text>
                <Text style={[styles.timelineStepSub, { color: theme.onBrandGold }]}>In 2 Weeks</Text>
              </View>
            </View>

            <Text style={[styles.timelineRuleText, { color: theme.textMuted }]}>
              {scheduledAdvanceWeek
                ? `Progression Rule: Week ${activeCycleWeekNumber} → Week ${((activeCycleWeekNumber % 8) + 1)} → Week ${scheduledAdvanceWeek} → Week ${((scheduledAdvanceWeek % 8) + 1)} → Week 8 → Week 1`
                : 'Default Progression: Cycles sequentially from Week 1 through Week 8 in a rolling loop.'}
            </Text>
          </View>

          {/* Week Selector Pills (Week 1 through Week 8) */}
          <View style={styles.weekPickerRow}>
            <Text style={[styles.weekPickerLabel, { color: theme.brandGold }]}>Browse & Schedule Cycle Week:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {INITIAL_CYCLE_WEEKS.map((w) => {
                const isSelected = browsingWeekNumber === w.weekNumber;
                const isCurrent = activeCycleWeekNumber === w.weekNumber;
                return (
                  <TouchableOpacity
                    key={w.weekNumber}
                    onPress={() => setBrowsingWeekNumber(w.weekNumber)}
                    style={[
                      styles.weekSelectPill,
                      isSelected
                        ? { backgroundColor: theme.primary, borderColor: theme.primary }
                        : { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: isSelected ? theme.textInverse : theme.textPrimary }}>
                      Week {w.weekNumber}
                    </Text>
                    {isCurrent && (
                      <View style={styles.currentDot} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Browsed Week Action Card */}
          <View style={[styles.weekActionCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <View style={{ gap: 4 }}>
              <Text style={[styles.weekActionTitle, { color: theme.textPrimary }]}>
                Week {browsingWeekNumber}: {INITIAL_CYCLE_WEEKS[browsingWeekNumber - 1]?.title}
              </Text>
              <Text style={[styles.weekActionDesc, { color: theme.textSecondary }]}>
                {INITIAL_CYCLE_WEEKS[browsingWeekNumber - 1]?.description}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => handleScheduleAdvanceWeek(browsingWeekNumber)}
              style={[styles.scheduleBtn, { backgroundColor: theme.brandGold }]}
            >
              <Ionicons name="calendar-outline" size={15} color={theme.onBrandGold} />
              <Text style={[styles.scheduleBtnText, { color: theme.onBrandGold }]}>
                Schedule Week {browsingWeekNumber} to Take Effect in 2 Weeks
              </Text>
            </TouchableOpacity>
          </View>

          {/* Locked Dishes for Monday - Friday */}
          <View style={styles.daysList}>
            {browsedCyclePlan.days.map((d: CycleDayPlan) => (
              <View key={d.day} style={[styles.dayCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
                <View style={styles.dayHeader}>
                  <Text style={[styles.dayName, { color: theme.brandGold }]}>{d.day}</Text>
                  <View style={styles.lockedBadge}>
                    <Ionicons name="lock-closed" size={10} color={theme.textMuted} />
                    <Text style={{ fontSize: 10, color: theme.textMuted, fontWeight: '700' }}>Locked</Text>
                  </View>
                </View>

                <View style={styles.dishSlot}>
                  <Text style={[styles.slotLabel, { color: theme.textSecondary }]}>Main Meal:</Text>
                  <Text style={[styles.slotName, { color: theme.textPrimary }]}>{d.main_meal}</Text>
                </View>

                <View style={styles.dishSlot}>
                  <Text style={[styles.slotLabel, { color: theme.textSecondary }]}>Vegetarian:</Text>
                  <Text style={[styles.slotName, { color: theme.textPrimary }]}>{d.vegetarian_meal}</Text>
                </View>

                <View style={styles.dishSlot}>
                  <Text style={[styles.slotLabel, { color: theme.textSecondary }]}>Healthy Meal:</Text>
                  <Text style={[styles.slotName, { color: theme.textPrimary }]}>{d.healthy_meal}</Text>
                </View>

                <View style={styles.dishSlot}>
                  <Text style={[styles.slotLabel, { color: theme.textSecondary }]}>Curry of the Day:</Text>
                  <Text style={[styles.slotName, { color: theme.textPrimary }]}>{d.curry_of_the_day}</Text>
                </View>

                <View style={styles.dishSlot}>
                  <Text style={[styles.slotLabel, { color: theme.textSecondary }]}>Gourmet Sandwich:</Text>
                  <Text style={[styles.slotName, { color: theme.textPrimary }]}>{d.gourmet_sandwich}</Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {/* --- Edit Dish Modal (NAME AND PRICE ONLY) --- */}
      <Modal visible={!!editingItem} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Edit Menu Item</Text>
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              Per operational guidelines, only the Item Name and Price are editable.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Dish Name:</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.brandGold }]}>Base Price (ZAR):</Text>
              <TextInput
                value={editPrice}
                onChangeText={setEditPrice}
                keyboardType="decimal-pad"
                style={[styles.inputField, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.surfaceBorder }]}
              />
            </View>

            {/* Read-Only Notice */}
            <View style={[styles.lockedInfoBox, { backgroundColor: theme.chipBg }]}>
              <Ionicons name="lock-closed" size={14} color={theme.textMuted} />
              <Text style={{ fontSize: 11, color: theme.textMuted, flex: 1 }}>
                Ingredients, dietary tags, and chef descriptions are locked by the culinary team and cannot be changed here.
              </Text>
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity onPress={() => setEditingItem(null)} style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}>
                <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveEdit} style={[styles.modalSaveBtn, { backgroundColor: theme.primary }]}>
                <Text style={{ color: theme.textInverse, fontWeight: '800' }}>Save Changes</Text>
              </TouchableOpacity>
            </View>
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
  topSwitcher: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  segmentTrack: {
    flexDirection: 'row',
    height: 40,
    borderRadius: 20,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 17,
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
  searchWrapper: {
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
  },
  categoriesRow: {
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  categoryPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 10,
  },
  dishCard: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  dishThumbnail: {
    width: 70,
    height: 70,
    borderRadius: 10,
  },
  dishInfo: {
    flex: 1,
    gap: 3,
  },
  dishTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dishName: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  availChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dishCategoryTag: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  dishDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
  dishBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  dishPrice: {
    fontSize: 14,
    fontWeight: '800',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cycleContainer: {
    padding: 16,
    gap: 14,
    paddingBottom: 40,
  },
  cycleNoticeBanner: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  cycleNoticeTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  cycleNoticeDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  timelineCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  timelineHeading: {
    fontSize: 13,
    fontWeight: '800',
  },
  timelineFlow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  timelineStep: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    gap: 2,
  },
  timelineStepText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  timelineStepSub: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '600',
  },
  timelineRuleText: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  weekPickerRow: {
    gap: 6,
  },
  weekPickerLabel: {
    fontSize: 11,
    fontWeight: '800',
  },
  weekSelectPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  currentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#43A047',
  },
  weekActionCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  weekActionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  weekActionDesc: {
    fontSize: 12,
  },
  scheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 19,
  },
  scheduleBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  daysList: {
    gap: 10,
  },
  dayCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.1)',
    paddingBottom: 6,
  },
  dayName: {
    fontSize: 14,
    fontWeight: '800',
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dishSlot: {
    gap: 2,
  },
  slotLabel: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  slotName: {
    fontSize: 12,
    fontWeight: '600',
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
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  modalSub: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: -6,
    lineHeight: 15,
  },
  inputGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputField: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  lockedInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
