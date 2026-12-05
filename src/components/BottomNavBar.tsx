import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  AccessibilityInfo,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

export type TabScreen = 'home' | 'orders' | 'profile';

interface BottomNavBarProps {
  currentTab: TabScreen;
  onTabChange: (tab: TabScreen) => void;
  unreadMessageCount?: number;
  activeOrderCount?: number;
}

function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    let alive = true;

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
      setReduced(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }

    if (AccessibilityInfo.isReduceTransparencyEnabled) {
      AccessibilityInfo.isReduceTransparencyEnabled()
        .then((val) => {
          if (alive) setReduced(Boolean(val));
        })
        .catch(() => {});
    }

    const sub = AccessibilityInfo.addEventListener?.(
      'reduceTransparencyChanged' as any,
      (val: boolean) => {
        if (alive) setReduced(Boolean(val));
      }
    );

    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);

  return reduced;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  currentTab,
  onTabChange,
  unreadMessageCount = 0,
  activeOrderCount = 0,
}) => {
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceTransparency = useReduceTransparency();

  const bottomOffset = Math.max(insets.bottom, Platform.OS === 'ios' ? 16 : 12);

  // Frosted translucent surface when transparency is allowed; opaque elevated surface otherwise.
  const pillFill = reduceTransparency
    ? theme.surfaceElevated
    : isDark
    ? 'rgba(28, 28, 30, 0.72)'
    : 'rgba(255, 255, 255, 0.74)';

  const webBlurStyle =
    Platform.OS === 'web' && !reduceTransparency
      ? ({
          backdropFilter: 'blur(22px) saturate(1.4)',
          WebkitBackdropFilter: 'blur(22px) saturate(1.4)',
        } as any)
      : null;

  const tabs: {
    key: TabScreen;
    label: string;
    iconActive: keyof typeof Ionicons.glyphMap;
    iconInactive: keyof typeof Ionicons.glyphMap;
    showDot?: boolean;
    badgeCount?: number;
  }[] = [
    { key: 'home', label: 'Home', iconActive: 'home', iconInactive: 'home-outline' },
    {
      key: 'orders',
      label: 'Orders',
      iconActive: 'document-text',
      iconInactive: 'document-text-outline',
      showDot: activeOrderCount > 0,
    },
    {
      key: 'profile',
      label: 'Profile',
      iconActive: 'person',
      iconInactive: 'person-outline',
      badgeCount: unreadMessageCount,
    },
  ];

  return (
    <View style={[styles.outerWrapper, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View
        testID="bottom-nav-pill"
        style={[
          styles.glassShell,
          {
            borderColor: theme.glassBorder,
            shadowColor: isDark ? '#000000' : '#09090B',
          },
        ]}
      >
        {Platform.OS !== 'web' && !reduceTransparency && (
          <BlurView
            intensity={isDark ? 48 : 62}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        )}

        <View
          accessibilityRole="tablist"
          style={[
            styles.glassInner,
            { backgroundColor: pillFill },
            webBlurStyle,
          ]}
        >
          {tabs.map((tab) => {
            const isSelected = currentTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                testID={`tab-${tab.key}`}
                activeOpacity={0.75}
                onPress={() => onTabChange(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={
                  tab.badgeCount && tab.badgeCount > 0
                    ? `${tab.label}, ${tab.badgeCount} unread`
                    : tab.showDot
                    ? `${tab.label}, active orders`
                    : tab.label
                }
                style={[
                  styles.tabButton,
                  isSelected && { backgroundColor: theme.primaryMuted },
                ]}
              >
                <View style={styles.iconWithDot}>
                  <Ionicons
                    name={isSelected ? tab.iconActive : tab.iconInactive}
                    size={19}
                    color={isSelected ? theme.textPrimary : theme.textMuted}
                  />
                  {tab.showDot ? (
                    <View
                      testID="orders-active-dot"
                      style={[styles.liveDot, { backgroundColor: theme.primary }]}
                    />
                  ) : null}
                  {tab.badgeCount && tab.badgeCount > 0 ? (
                    <View style={[styles.badge, { backgroundColor: theme.error }]}>
                      <Text style={styles.badgeText}>
                        {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: isSelected ? theme.textPrimary : theme.textMuted },
                    isSelected && styles.tabLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  glassShell: {
    borderRadius: 34,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 8,
    maxWidth: 420,
    width: '100%',
  },
  glassInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  tabButton: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 26,
  },
  iconWithDot: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tabLabelActive: {
    fontWeight: '700',
  },
});
