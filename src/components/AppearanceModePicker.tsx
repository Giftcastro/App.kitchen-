import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { ThemeMode } from '../types';

const OPTIONS: { mode: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { mode: 'system', label: 'Match Device', icon: 'phone-portrait-outline' },
  { mode: 'light', label: 'Light', icon: 'sunny-outline' },
  { mode: 'dark', label: 'Dark', icon: 'moon-outline' },
];

/**
 * Light, dark, or follow the device. Used on the customer Settings page and in the admin
 * portal, so both behave the same way.
 */
export const AppearanceModePicker: React.FC = () => {
  const { theme, themeMode, setThemeMode, isDark } = useTheme();

  return (
    <View>
      <View style={[styles.track, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]} accessibilityRole="radiogroup">
        {OPTIONS.map((opt) => {
          const isSelected = themeMode === opt.mode;
          return (
            <TouchableOpacity
              key={opt.mode}
              testID={`appearance-${opt.mode}`}
              activeOpacity={0.8}
              onPress={() => setThemeMode(opt.mode)}
              style={[styles.option, isSelected && { backgroundColor: theme.primary }]}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${opt.label} appearance`}
            >
              <Ionicons name={opt.icon} size={14} color={isSelected ? theme.onPrimary : theme.textSecondary} />
              <Text
                style={[styles.optionText, { color: isSelected ? theme.onPrimary : theme.textSecondary }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={[styles.hint, { color: theme.textMuted }]}>
        {themeMode === 'system'
          ? `Following this device, which is set to ${isDark ? 'dark' : 'light'}. It changes when the device does.`
          : `Always ${themeMode}, whatever this device is set to.`}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3, gap: 3 },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 6,
    borderRadius: 9,
  },
  optionText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },
  hint: { fontSize: 11, marginTop: 8, lineHeight: 15 },
});
