import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface BrandHeaderProps {
  compact?: boolean;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({ compact = false }) => {
  const { theme, isDark } = useTheme();

  return (
    <View style={[styles.container, compact && styles.compactContainer]}>
      {/* Official Kitchen Co. Logo */}
      <Image
        source={require('../../assets/logo.png')}
        style={[
          styles.logoImage,
          compact && styles.compactLogo,
          // If in dark mode, ensure logo displays cleanly
          !isDark && styles.logoLightMode,
        ]}
        resizeMode="contain"
      />

      <Text style={[styles.title, { color: theme.textPrimary }, compact && styles.compactTitle]}>
        Kitchen Co.
      </Text>
      <Text style={[styles.subtitle, { color: theme.textSecondary }, compact && styles.compactSubtitle]}>
        Corporate Lunch Delivery
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 18,
  },
  compactContainer: {
    marginVertical: 8,
  },
  logoImage: {
    width: 64,
    height: 64,
    marginBottom: 8,
  },
  compactLogo: {
    width: 44,
    height: 44,
    marginBottom: 4,
  },
  logoLightMode: {
    // Keeps logo crisp
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  compactTitle: {
    fontSize: 18,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
    letterSpacing: 0.2,
  },
  compactSubtitle: {
    fontSize: 11,
  },
});
