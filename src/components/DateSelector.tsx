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
import { useTheme } from '../theme/ThemeContext';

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
  const { theme, isDark } = useTheme();
  const scrollViewRef = useRef<ScrollView>(null);

  // Auto-scroll to selected index on mount or change
  useEffect(() => {
    const selectedIndex = deliveryDates.findIndex((d) => d.dateString === selectedDate);
    if (selectedIndex > 0 && scrollViewRef.current) {
      scrollViewRef.current.scrollTo({
        x: Math.max(0, (selectedIndex - 1) * 68),
        animated: true,
      });
    }
  }, [selectedDate, deliveryDates]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.background,
          borderBottomColor: theme.surfaceBorder,
        },
      ]}
    >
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
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.surfaceBorder,
                },
                isSelected && {
                  backgroundColor: isDark ? '#FFFFFF' : '#000000',
                  borderColor: isDark ? '#FFFFFF' : '#000000',
                },
                isLocked && {
                  backgroundColor: theme.surfaceHighlight,
                  borderColor: theme.surfaceBorder,
                  opacity: 0.45,
                },
              ]}
            >
              {/* Day Name */}
              <Text
                style={[
                  styles.dayName,
                  { color: theme.textSecondary },
                  isSelected && { color: isDark ? '#000000' : '#FFFFFF', fontWeight: '800' },
                  isLocked && { color: theme.textMuted },
                ]}
              >
                {item.dayName.toUpperCase()}
              </Text>

              {/* Date Number */}
              <Text
                style={[
                  styles.dayNumber,
                  { color: theme.textPrimary },
                  isSelected && { color: isDark ? '#000000' : '#FFFFFF', fontWeight: '900' },
                  isLocked && { color: theme.textMuted },
                ]}
              >
                {item.dayNumber}
              </Text>

              {/* Month */}
              <Text
                style={[
                  styles.monthName,
                  { color: theme.textMuted },
                  isSelected && { color: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.7)' },
                ]}
              >
                {item.monthName}
              </Text>

              {/* Minimal Status Indicator */}
              {isHoliday ? (
                <View style={[styles.statusDot, { backgroundColor: theme.error }]} />
              ) : isLocked ? (
                <Ionicons name="lock-closed" size={8} color={theme.textMuted} style={styles.lockIcon} />
              ) : isSelected ? (
                <View style={[styles.selectedIndicator, { backgroundColor: isDark ? '#000000' : '#FFFFFF' }]} />
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  scrollContent: {
    paddingHorizontal: 12,
    gap: 6,
  },
  chip: {
    width: 60,
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  dayName: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dayNumber: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 1,
  },
  monthName: {
    fontSize: 9,
    fontWeight: '600',
    marginTop: -1,
  },
  statusDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
  lockIcon: {
    marginTop: 2,
  },
  selectedIndicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 2,
  },
});
