import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeliveryDateOption } from '../types';
import { colors } from '../theme';

interface CutoffBannerProps {
  selectedOption?: DeliveryDateOption;
}

export const CutoffBanner: React.FC<CutoffBannerProps> = ({ selectedOption }) => {
  if (!selectedOption) return null;

  const isHoliday = selectedOption.isHoliday;
  const isLocked = selectedOption.isLocked;

  if (isHoliday) {
    return (
      <View style={[styles.container, styles.holidayContainer]}>
        <Ionicons name="alert-circle" size={18} color={colors.error} />
        <View style={styles.textWrapper}>
          <Text style={[styles.title, styles.holidayTitle]}>
            Delivery Unavailable — {selectedOption.holidayName || 'Public Holiday'}
          </Text>
          <Text style={styles.subtitle}>
            Kitchen Co. central kitchens are closed on official South African statutory holidays.
          </Text>
        </View>
      </View>
    );
  }

  if (isLocked) {
    return (
      <View style={[styles.container, styles.lockedContainer]}>
        <Ionicons name="lock-closed" size={18} color={colors.textMuted} />
        <View style={styles.textWrapper}>
          <Text style={[styles.title, styles.lockedTitle]}>
            Ordering Closed for this Date
          </Text>
          <Text style={styles.subtitle}>
            The 48-hour advance notice window (10:00 AM SAST cutoff) has passed for {selectedOption.dayName}, {selectedOption.dayNumber} {selectedOption.monthName}.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.iconBadge}>
        <Ionicons name="time" size={16} color={colors.goldWarning} />
      </View>
      <View style={styles.textWrapper}>
        <Text style={styles.title}>10:00 AM SAST Cutoff Notice</Text>
        <Text style={styles.noticeText}>{selectedOption.noticeBannerText}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.goldWarningSurface,
    borderColor: colors.goldWarningBorder,
    borderWidth: 1,
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 12,
    gap: 10,
  },
  holidayContainer: {
    backgroundColor: colors.errorSurface,
    borderColor: colors.errorBorder,
  },
  lockedContainer: {
    backgroundColor: '#1C1F26',
    borderColor: '#2D323E',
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
    color: colors.goldWarning,
    letterSpacing: 0.3,
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  holidayTitle: {
    color: colors.error,
  },
  lockedTitle: {
    color: colors.textSecondary,
  },
  noticeText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textPrimary,
    lineHeight: 18,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '400',
    color: colors.textSecondary,
    lineHeight: 16,
  },
});
