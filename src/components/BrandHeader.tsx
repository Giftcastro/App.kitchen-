import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

interface BrandHeaderProps {
  compact?: boolean;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({ compact = false }) => {
  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      {/* Brand Icon Mark */}
      <View style={[styles.iconWrapper, compact && styles.compactIconWrapper]}>
        <View style={styles.iconBackground}>
          <Ionicons
            name="restaurant"
            size={compact ? 22 : 32}
            color={colors.primary}
          />
        </View>
        <View style={styles.badgePulse} />
      </View>

      {/* Brand Typography */}
      <Text style={[styles.title, compact && styles.compactTitle]}>
        Kitchen Co<Text style={styles.titleDot}>.</Text>
      </Text>
      <Text style={[styles.subtitle, compact && styles.compactSubtitle]}>
        Corporate Meal Delivery
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 20,
  },
  compactContainer: {
    marginVertical: 10,
  },
  iconWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  compactIconWrapper: {
    marginBottom: 8,
  },
  iconBackground: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5,
    borderColor: colors.surfaceBorderLight,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  badgePulse: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.background,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.textPrimary,
  },
  compactTitle: {
    fontSize: 22,
  },
  titleDot: {
    color: colors.primary,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 4,
    letterSpacing: 0.2,
  },
  compactSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
