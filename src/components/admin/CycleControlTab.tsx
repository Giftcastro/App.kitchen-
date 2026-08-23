import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';

export const CycleControlTab: React.FC = () => {
  const { theme } = useTheme();
  const {
    cycleWeeks,
    activeCycleWeekNumber,
    isAdvanceCycleLocked,
    setActiveCycleWeek,
    toggleAdvanceCycleLock,
  } = useCart();

  const handleSetCycle = (weekNum: number) => {
    Alert.alert(
      'Set Active Cycle',
      `Activate 'Week ${weekNum}' as the live rotation for Chef's Choice advance menu?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Activate Cycle',
          onPress: () => setActiveCycleWeek(weekNum),
        },
      ]
    );
  };

  const activeWeek = cycleWeeks.find((w) => w.weekNumber === activeCycleWeekNumber) || cycleWeeks[2];

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      {/* 1. Active Cycle Indicator Card */}
      <View style={[styles.activeCard, { backgroundColor: theme.primaryMuted, borderColor: theme.primary }]}>
        <View style={styles.activeTop}>
          <View style={[styles.badge, { backgroundColor: theme.primary }]}>
            <Text style={styles.badgeText}>LIVE CYCLE</Text>
          </View>
          <Text style={[styles.activeDates, { color: theme.textSecondary }]}>
            Monday 24 Aug – Friday 28 Aug
          </Text>
        </View>

        <Text style={[styles.activeTitle, { color: theme.textPrimary }]}>
          Currently Active: Week {activeWeek.weekNumber} of 8-Week Rotation
        </Text>
        <Text style={[styles.activeDesc, { color: theme.textSecondary }]}>
          {activeWeek.title} — {activeWeek.description} ({activeWeek.mealCount} configured meals)
        </Text>
      </View>

      {/* 2. Advance Ordering Lock Toggle */}
      <View style={[styles.toggleCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.toggleLeft}>
          <Ionicons
            name={isAdvanceCycleLocked ? 'lock-closed' : 'lock-open-outline'}
            size={20}
            color={isAdvanceCycleLocked ? theme.goldWarning : theme.primary}
          />
          <View style={styles.toggleTextContainer}>
            <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
              Advance 2-Week Ordering Lock
            </Text>
            <Text style={[styles.toggleSubtitle, { color: theme.textSecondary }]}>
              {isAdvanceCycleLocked
                ? 'Next week cycle is locked for admin chef review'
                : 'Users can browse and schedule lunches up to 14 weekdays out'}
            </Text>
          </View>
        </View>

        <Switch
          value={!isAdvanceCycleLocked}
          onValueChange={toggleAdvanceCycleLock}
          trackColor={{ false: theme.surfaceBorder, true: theme.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      {/* 3. 8-Week Cycle Grid Selector */}
      <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
        8-WEEK ROTATING CHEF'S CHOICE CALENDAR
      </Text>

      <View style={styles.cycleGrid}>
        {cycleWeeks.map((week) => {
          const isActive = week.status === 'active_now';
          const isNext = week.status === 'scheduled_next';

          return (
            <View
              key={week.weekNumber}
              style={[
                styles.weekCard,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
                isActive && { borderColor: theme.primary, backgroundColor: theme.primaryMuted },
                isNext && { borderColor: theme.goldWarning },
              ]}
            >
              <View style={styles.weekHeaderRow}>
                <View style={styles.weekNumberBadge}>
                  <Text style={[styles.weekNumberText, { color: theme.primary }]}>
                    WEEK {week.weekNumber}
                  </Text>
                </View>

                {isActive ? (
                  <View style={[styles.statusTag, { backgroundColor: theme.successSurface }]}>
                    <Text style={[styles.statusTagText, { color: theme.success }]}>Active Now</Text>
                  </View>
                ) : isNext ? (
                  <View style={[styles.statusTag, { backgroundColor: theme.goldWarningSurface }]}>
                    <Text style={[styles.statusTagText, { color: theme.goldWarning }]}>Scheduled Next</Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.weekTitle, { color: theme.textPrimary }]}>{week.title}</Text>
              <Text style={[styles.weekDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                {week.description}
              </Text>
              <Text style={[styles.weekMeta, { color: theme.textMuted }]}>
                {week.mealCount} Dishes in Cycle
              </Text>

              <View style={[styles.divider, { backgroundColor: theme.surfaceBorder }]} />

              <View style={styles.weekActions}>
                {!isActive && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => handleSetCycle(week.weekNumber)}
                    style={[styles.setCycleBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}
                  >
                    <Text style={[styles.setCycleBtnText, { color: theme.primary }]}>
                      Set as Live Cycle
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={() =>
                    Alert.alert(`Week ${week.weekNumber} Recipes`, `Contains ${week.mealCount} standard recipes. Recipe editor will open in portal.`)
                  }
                  style={styles.editMealsBtn}
                >
                  <Text style={[styles.editMealsBtnText, { color: theme.textSecondary }]}>
                    View Recipes ({week.mealCount})
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.footerSpacing} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  activeCard: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    gap: 6,
  },
  activeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  activeDates: {
    fontSize: 11,
    fontWeight: '600',
  },
  activeTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  activeDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  toggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  toggleTextContainer: {
    flex: 1,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  toggleSubtitle: {
    fontSize: 11,
    marginTop: 1,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 4,
    marginLeft: 4,
  },
  cycleGrid: {
    gap: 10,
  },
  weekCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    gap: 6,
  },
  weekHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weekNumberBadge: {
    paddingVertical: 2,
  },
  weekNumberText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  weekTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  weekDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  weekMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  weekActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  setCycleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  setCycleBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  editMealsBtn: {
    paddingVertical: 6,
  },
  editMealsBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerSpacing: {
    height: 40,
  },
});
