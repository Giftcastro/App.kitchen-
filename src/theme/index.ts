import { ThemeColors } from '../types';

export const darkColors: ThemeColors = {
  background: '#0D0D0D',
  backgroundSecondary: '#141414',
  surface: '#181818',
  surfaceElevated: '#222222',
  surfaceHighlight: '#2A2A2A',
  surfaceBorder: '#2C2C2E',
  surfaceBorderLight: '#3A3A3C',

  // Monochromatic Minimalist Brand Accent (Crisp White in Dark Mode)
  primary: '#FFFFFF',
  primaryLight: '#F4F4F5',
  primaryDark: '#E4E4E7',
  primaryMuted: 'rgba(255, 255, 255, 0.12)',
  primaryGlow: 'rgba(255, 255, 255, 0.25)',

  // Typography
  textPrimary: '#FFFFFF',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  textInverse: '#000000',

  // Status & Subtle Alerts (Monochrome / Muted)
  goldWarning: '#E4E4E7',
  goldWarningSurface: 'rgba(255, 255, 255, 0.08)',
  goldWarningBorder: 'rgba(255, 255, 255, 0.2)',

  error: '#F87171',
  errorSurface: 'rgba(248, 113, 113, 0.12)',
  errorBorder: 'rgba(248, 113, 113, 0.3)',

  success: '#34D399',
  successSurface: 'rgba(52, 211, 153, 0.12)',
  successBorder: 'rgba(52, 211, 153, 0.3)',

  // Inputs & Controls
  inputBackground: '#1C1C1E',
  inputBorder: '#2C2C2E',
  inputBorderFocus: '#FFFFFF',
  buttonDisabled: '#27272A',
  buttonDisabledText: '#71717A',

  // Badges & Tags
  tagBackground: '#202022',
  tagBorder: '#303034',
  tagText: '#E4E4E7',

  // Liquid Glass Tokens
  glassBackground: 'rgba(24, 24, 27, 0.82)',
  glassBorder: 'rgba(255, 255, 255, 0.15)',
  glassPill: 'rgba(39, 39, 42, 0.88)',

  overlay: 'rgba(0, 0, 0, 0.8)',
  isDark: true,
};

export const lightColors: ThemeColors = {
  background: '#FAFAFA',
  backgroundSecondary: '#F4F4F5',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceHighlight: '#F4F4F5',
  surfaceBorder: '#E4E4E7',
  surfaceBorderLight: '#D4D4D8',

  // Monochromatic Minimalist Brand Accent (Deep Black in Light Mode)
  primary: '#000000',
  primaryLight: '#27272A',
  primaryDark: '#000000',
  primaryMuted: 'rgba(0, 0, 0, 0.08)',
  primaryGlow: 'rgba(0, 0, 0, 0.15)',

  // Typography
  textPrimary: '#09090B',
  textSecondary: '#71717A',
  textMuted: '#A1A1AA',
  textInverse: '#FFFFFF',

  // Status & Subtle Alerts (Monochrome / Muted)
  goldWarning: '#3F3F46',
  goldWarningSurface: 'rgba(0, 0, 0, 0.05)',
  goldWarningBorder: 'rgba(0, 0, 0, 0.15)',

  error: '#DC2626',
  errorSurface: 'rgba(220, 38, 38, 0.08)',
  errorBorder: 'rgba(220, 38, 38, 0.25)',

  success: '#059669',
  successSurface: 'rgba(5, 150, 105, 0.08)',
  successBorder: 'rgba(5, 150, 105, 0.25)',

  // Inputs & Controls
  inputBackground: '#F4F4F5',
  inputBorder: '#E4E4E7',
  inputBorderFocus: '#09090B',
  buttonDisabled: '#E4E4E7',
  buttonDisabledText: '#A1A1AA',

  // Badges & Tags
  tagBackground: '#F4F4F5',
  tagBorder: '#E4E4E7',
  tagText: '#27272A',

  // Liquid Glass Tokens
  glassBackground: 'rgba(255, 255, 255, 0.85)',
  glassBorder: 'rgba(0, 0, 0, 0.09)',
  glassPill: 'rgba(244, 244, 245, 0.9)',

  overlay: 'rgba(0, 0, 0, 0.65)',
  isDark: false,
};

export const colors = darkColors;
