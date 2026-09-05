import { ThemeColors } from '../types';

export const typography = {
  heading: 'GotchaGothic',
  headingLight: 'GotchaGothic-Light',
  headingStamp: 'GotchaGothic-StampBasic',
  body: 'RobotoCondensed_400Regular',
  bodyMedium: 'RobotoCondensed_500Medium',
  bodyBold: 'RobotoCondensed_700Bold',
};

export const darkColors: ThemeColors = {
  background: '#121212',
  backgroundSecondary: '#18181A',
  surface: '#1C1C1E',
  surfaceElevated: '#242426',
  surfaceHighlight: '#2A2A2E',
  surfaceBorder: '#2E2E32',
  surfaceBorderLight: '#3C3C42',

  // Monochromatic Primary Accent (Cream / White on dark)
  primary: '#F7F2E8',
  primaryLight: '#FFFFFF',
  primaryDark: '#EFE9DC',
  primaryMuted: 'rgba(247, 242, 232, 0.12)',
  primaryGlow: 'rgba(247, 242, 232, 0.25)',

  // Typography (Warm Cream primary on dark carbon)
  textPrimary: '#F7F2E8',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  textInverse: '#121212',

  // Status & Subtle Alerts
  goldWarning: '#F7F2E8',
  goldWarningSurface: 'rgba(247, 242, 232, 0.10)',
  goldWarningBorder: 'rgba(247, 242, 232, 0.25)',

  error: '#F87171',
  errorSurface: 'rgba(248, 113, 113, 0.12)',
  errorBorder: 'rgba(248, 113, 113, 0.3)',

  success: '#34D399',
  successSurface: 'rgba(52, 211, 153, 0.12)',
  successBorder: 'rgba(52, 211, 153, 0.3)',

  // Inputs & Controls
  inputBackground: '#1C1C1E',
  inputBorder: '#2E2E32',
  inputBorderFocus: '#F7F2E8',
  buttonDisabled: '#27272A',
  buttonDisabledText: '#71717A',

  // Badges & Tags
  tagBackground: '#242426',
  tagBorder: '#323236',
  tagText: '#F7F2E8',

  // Liquid Glass Tokens
  glassBackground: 'rgba(24, 24, 27, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  glassPill: 'rgba(36, 36, 38, 0.9)',

  overlay: 'rgba(0, 0, 0, 0.8)',
  isDark: true,
};

export const lightColors: ThemeColors = {
  background: '#F7F2E8', // Warm Cream / Linen
  backgroundSecondary: '#EFE9DC',
  surface: '#FFFFFF', // Crisp White Cards
  surfaceElevated: '#FFFFFF',
  surfaceHighlight: '#EFE9DC',
  surfaceBorder: '#E5DFD3',
  surfaceBorderLight: '#ECE6DB',

  // Executive Black Primary Accent
  primary: '#121212',
  primaryLight: '#2C2C2E',
  primaryDark: '#000000',
  primaryMuted: 'rgba(18, 18, 18, 0.08)',
  primaryGlow: 'rgba(18, 18, 18, 0.20)',

  // Typography (Sharp Carbon Black)
  textPrimary: '#121212',
  textSecondary: '#4E4E4E',
  textMuted: '#767676',
  textInverse: '#FFFFFF',

  // Status & Subtle Alerts
  goldWarning: '#121212',
  goldWarningSurface: '#EFE9DC',
  goldWarningBorder: '#DDD6C8',

  error: '#DC2626',
  errorSurface: 'rgba(220, 38, 38, 0.08)',
  errorBorder: 'rgba(220, 38, 38, 0.25)',

  success: '#059669',
  successSurface: 'rgba(5, 150, 105, 0.08)',
  successBorder: 'rgba(5, 150, 105, 0.25)',

  // Inputs & Controls
  inputBackground: '#FFFFFF',
  inputBorder: '#E5DFD3',
  inputBorderFocus: '#121212',
  buttonDisabled: '#EAE4D8',
  buttonDisabledText: '#A1A1AA',

  // Badges & Tags
  tagBackground: '#EFE9DC',
  tagBorder: '#E5DFD3',
  tagText: '#121212',

  // Liquid Glass Tokens
  glassBackground: 'rgba(247, 242, 232, 0.92)',
  glassBorder: 'rgba(18, 18, 18, 0.08)',
  glassPill: 'rgba(239, 233, 220, 0.95)',

  overlay: 'rgba(0, 0, 0, 0.65)',
  isDark: false,
};

export const colors = lightColors;
