import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeliveryDateOption } from '../types';
import { useTheme } from '../theme/ThemeContext';

interface CutoffBannerProps {
  selectedOption?: DeliveryDateOption;
  isCollapsed?: boolean;
}

export const CutoffBanner: React.FC<CutoffBannerProps> = ({ selectedOption, isCollapsed = false }) => {
  const { theme } = useTheme();

  if (!selectedOption || isCollapsed) return null;

  const isHoliday = selectedOption.isHoliday;
  const isLocked = selectedOption.isLocked;

  if (isHoliday) {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.errorSurface,
            borderColor: theme.errorBorder,
          },
        ]}
      >
        <Ionicons name="alert-circle" size={18} color={theme.error} />
        <View style={styles.textWrapper}>
          <Text style={[styles.title, { color: theme.error }]}>
            Delivery Unavailable — {selectedOption.holidayName || 'Public Holiday'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Kitchen Co. central kitchens are closed on official South African statutory holidays.
          </Text>
        </View>
      </View>
    );
  }

  if (isLocked) {
    return (
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.surfaceHighlight,
            borderColor: theme.surfaceBorder,
          },
        ]}
      >
        <Ionicons name="lock-closed" size={18} color={theme.textMuted} />
        <View style={styles.textWrapper}>
          <Text style={[styles.title, { color: theme.textSecondary }]}>
            Ordering Closed for this Date
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            The 48-hour advance notice window (10:00 AM SAST cutoff) has passed for {selectedOption.dayName}, {selectedOption.dayNumber} {selectedOption.monthName}.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.goldWarningSurface,
          borderColor: theme.goldWarningBorder,
        },
      ]}
    >
      <View style={styles.iconBadge}>
        <Ionicons name="time" size={16} color={theme.goldWarning} />
      </View>
      <View style={styles.textWrapper}>
        <Text style={[styles.title, { color: theme.goldWarning }]}>10:00 AM SAST Cutoff Notice</Text>
        <Text style={[styles.noticeText, { color: theme.textPrimary }]}>{selectedOption.noticeBannerText}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 6,
    padding: 10,
    gap: 10,
  },
  iconBadge: {
    marginTop: 2,
  },
  textWrapper: {
    flex: 1,
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  noticeText: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 15,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '400',
    lineHeight: 15,
  },
});
