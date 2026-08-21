import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeliveryDateOption } from '../types';
import { colors } from '../theme';

interface DateSelectorProps {
  deliveryDates: DeliveryDateOption[];
  selectedDate: string;
  onSelectDate: (dateString: string) => void;
}

export const DateSelector: React.FC<DateSelectorProps> = ({
  deliveryDates,
  selectedDate,
  onSelectDate,
}) => {
  const scrollViewRef = useRef<ScrollView>(null);

  // Auto-scroll to selected index on mount or change
  useEffect(() => {
    const selectedIndex = deliveryDates.findIndex((d) => d.dateString === selectedDate);
    if (selectedIndex > 0 && scrollViewRef.current) {
      scrollViewRef.current.scrollTo({
        x: Math.max(0, (selectedIndex - 1) * 88),
        animated: true,
      });
    }
  }, [selectedDate, deliveryDates]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleWrapper}>
          <Ionicons name="calendar-outline" size={15} color={colors.primary} />
          <Text style={styles.headerTitle}>14-Weekday Advance Schedule</Text>
        </View>
        <Text style={styles.headerSubtitle}>SAST (UTC+2)</Text>
      </View>

      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {deliveryDates.map((item) => {
          const isSelected = item.dateString === selectedDate;
          const isLocked = item.isLocked;
          const isHoliday = item.isHoliday;

          return (
            <TouchableOpacity
              key={item.dateString}
              activeOpacity={isLocked ? 0.9 : 0.7}
              disabled={isLocked}
              onPress={() => onSelectDate(item.dateString)}
              style={[
                styles.chip,
                isSelected && styles.chipSelected,
                isLocked && styles.chipDisabled,
              ]}
            >
              {/* Day Name */}
              <Text
                style={[
                  styles.dayName,
                  isSelected && styles.textSelected,
                  isLocked && styles.textDisabled,
                ]}
              >
                {item.dayName.toUpperCase()}
              </Text>

              {/* Date Number */}
              <Text
                style={[
                  styles.dayNumber,
                  isSelected && styles.textSelected,
                  isLocked && styles.textDisabled,
                ]}
              >
                {item.dayNumber}
              </Text>

              {/* Month */}
              <Text
                style={[
                  styles.monthName,
                  isSelected && styles.textSelectedMuted,
                  isLocked && styles.textDisabled,
                ]}
              >
                {item.monthName}
              </Text>

              {/* Status Badge */}
              {isHoliday ? (
                <View style={styles.holidayBadge}>
                  <Text style={styles.holidayBadgeText}>Closed (Holiday)</Text>
                </View>
              ) : isLocked ? (
                <View style={styles.lockedBadge}>
                  <Ionicons name="lock-closed" size={9} color={colors.textMuted} />
                  <Text style={styles.lockedBadgeText}>Locked</Text>
                </View>
              ) : isSelected ? (
                <View style={styles.activeDot} />
              ) : (
                <View style={styles.openBadge}>
                  <Text style={styles.openBadgeText}>Available</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 8,
    backgroundColor: colors.backgroundSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  titleWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  headerSubtitle: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  scrollContent: {
    paddingHorizontal: 12,
    gap: 8,
  },
  chip: {
    width: 82,
    height: 104,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryLight,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 6,
  },
  chipDisabled: {
    backgroundColor: '#16191E',
    borderColor: '#20242D',
    opacity: 0.6,
  },
  dayName: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 2,
    letterSpacing: 0.5,
  },
  dayNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    marginVertical: 1,
  },
  monthName: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 6,
  },
  textSelected: {
    color: '#FFFFFF',
  },
  textSelectedMuted: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  textDisabled: {
    color: colors.textMuted,
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#1E232B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  lockedBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.textMuted,
  },
  holidayBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 0.5,
    borderColor: colors.error,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 6,
  },
  holidayBadgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#F87171',
  },
  openBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  openBadgeText: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.success,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    marginTop: 2,
  },
});
