import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MenuType } from '../types';
import { useTheme } from '../theme/ThemeContext';

interface MenuSegmentToggleProps {
  activeMenuType: MenuType;
  onMenuTypeChange: (menuType: MenuType) => void;
}

export const MenuSegmentToggle: React.FC<MenuSegmentToggleProps> = ({
  activeMenuType,
  onMenuTypeChange,
}) => {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.surface,
          borderColor: theme.surfaceBorder,
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onMenuTypeChange('standard')}
        style={[
          styles.button,
          activeMenuType === 'standard' && [
            styles.buttonActive,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.surfaceBorderLight,
            },
          ],
        ]}
      >
        <Text
          style={[
            styles.text,
            { color: theme.textSecondary },
            activeMenuType === 'standard' && [
              styles.textActive,
              { color: theme.textPrimary },
            ],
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
          activeMenuType === 'chefs_choice' && [
            styles.buttonActive,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.surfaceBorderLight,
            },
          ],
        ]}
      >
        <View style={styles.chefButtonContent}>
          <Text
            style={[
              styles.text,
              { color: theme.textSecondary },
              activeMenuType === 'chefs_choice' && [
                styles.textActive,
                { color: theme.textPrimary },
              ],
            ]}
          >
            Chef's Choice
          </Text>
          <View
            style={[
              styles.cycleBadge,
              {
                backgroundColor: theme.primaryMuted,
                borderColor: theme.primary,
              },
            ]}
          >
            <Text style={[styles.cycleBadgeText, { color: theme.primary }]}>Week Cycle</Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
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
    borderWidth: 1,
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
  },
  textActive: {
    fontWeight: '700',
  },
  cycleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 0.5,
  },
  cycleBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
});
