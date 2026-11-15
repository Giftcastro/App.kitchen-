import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';

interface SubPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  backLabel?: string;
}

/** Header for pages opened from Profile: back arrow, title and an optional line under it. */
export const SubPageHeader: React.FC<SubPageHeaderProps> = ({ title, subtitle, onBack, backLabel = 'Back to Profile' }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.bar, { borderBottomColor: theme.surfaceBorder }]}>
      <TouchableOpacity
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={[styles.backBtn, { backgroundColor: theme.chipBg }]}
      >
        <Ionicons name="chevron-back" size={20} color={theme.textPrimary} />
      </TouchableOpacity>
      <View style={styles.titles}>
        <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: typography.heading,
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
});
