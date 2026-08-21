import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MenuType } from '../types';
import { colors } from '../theme';

interface MenuSegmentToggleProps {
  activeMenuType: MenuType;
  onMenuTypeChange: (menuType: MenuType) => void;
}

export const MenuSegmentToggle: React.FC<MenuSegmentToggleProps> = ({
  activeMenuType,
  onMenuTypeChange,
}) => {
  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onMenuTypeChange('standard')}
        style={[
          styles.button,
          activeMenuType === 'standard' && styles.buttonActive,
        ]}
      >
        <Text
          style={[
            styles.text,
            activeMenuType === 'standard' && styles.textActive,
          ]}
        >
          Standard Classics
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onMenuTypeChange('chefs_choice')}
        style={[
          styles.button,
          activeMenuType === 'chefs_choice' && styles.buttonActive,
        ]}
      >
        <View style={styles.chefButtonContent}>
          <Text
            style={[
              styles.text,
              activeMenuType === 'chefs_choice' && styles.textActive,
            ]}
          >
            Chef's Choice
          </Text>
          <View style={styles.cycleBadge}>
            <Text style={styles.cycleBadgeText}>Week Cycle</Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  button: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  buttonActive: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  chefButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  textActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  cycleBadge: {
    backgroundColor: colors.primaryMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: colors.primary,
  },
  cycleBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.primary,
  },
});
