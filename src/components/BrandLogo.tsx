import React from 'react';
import { Image, ImageStyle, StyleProp, View, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

interface BrandLogoProps {
  variant?: 'hero' | 'large' | 'standard' | 'compact';
  style?: StyleProp<ImageStyle>;
}

const ASPECT_RATIO = 1118 / 322;

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'standard',
  style,
}) => {
  const { isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const heroWidth = Math.min(Math.max(windowWidth - 56, 220), 300);
  const largeWidth = Math.min(Math.max(windowWidth - 72, 200), 264);

  const dimensions =
    variant === 'hero'
      ? { width: heroWidth, height: Math.round(heroWidth / ASPECT_RATIO) }
      : variant === 'large'
      ? { width: largeWidth, height: Math.round(largeWidth / ASPECT_RATIO) }
      : variant === 'compact'
      ? { width: 130, height: 38 }
      : { width: 200, height: 58 };

  const logoSource = isDark
    ? require('../../assets/logo_dark.png')
    : require('../../assets/logo_transparent.png');

  return (
    <View style={styles.wrapper}>
      <Image
        source={logoSource}
        style={[dimensions, style]}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
