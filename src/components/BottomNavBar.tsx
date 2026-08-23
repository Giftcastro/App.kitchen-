import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';

export type TabScreen = 'menu' | 'tracker' | 'profile' | 'admin';

interface BottomNavBarProps {
  currentTab: TabScreen;
  onTabChange: (tab: TabScreen) => void;
  cartItemCount?: number;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  currentTab,
  onTabChange,
}) => {
  const { theme, isDark } = useTheme();
  const { currentUser } = useAuth();

  const userRole = currentUser?.role || 'user';
  const hasCommandAccess = userRole === 'admin' || userRole === 'chef';

  return (
    <View style={styles.outerWrapper}>
      <View
        style={[
          styles.glassContainer,
          {
            backgroundColor: theme.glassBackground,
            borderColor: theme.glassBorder,
            shadowColor: isDark ? '#000000' : '#09090B',
          },
        ]}
      >
        {/* 1. Menu Tab */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => onTabChange('menu')}
          style={[
            styles.tabButton,
            currentTab === 'menu' && [
              styles.tabButtonActive,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)' },
            ],
          ]}
        >
          <Ionicons
            name={currentTab === 'menu' ? 'restaurant' : 'restaurant-outline'}
            size={18}
            color={currentTab === 'menu' ? theme.textPrimary : theme.textMuted}
          />
          <Text
            style={[
              styles.tabLabel,
              { color: currentTab === 'menu' ? theme.textPrimary : theme.textMuted },
              currentTab === 'menu' && styles.tabLabelActive,
            ]}
          >
            Menu
          </Text>
        </TouchableOpacity>

        {/* 2. Live Batch Delivery Tracker Tab */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => onTabChange('tracker')}
          style={[
            styles.tabButton,
            currentTab === 'tracker' && [
              styles.tabButtonActive,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)' },
            ],
          ]}
        >
          <View style={styles.iconWithDot}>
            <Ionicons
              name={currentTab === 'tracker' ? 'cube' : 'cube-outline'}
              size={18}
              color={currentTab === 'tracker' ? theme.textPrimary : theme.textMuted}
            />
            <View style={[styles.liveDot, { backgroundColor: theme.textPrimary }]} />
          </View>
          <Text
            style={[
              styles.tabLabel,
              { color: currentTab === 'tracker' ? theme.textPrimary : theme.textMuted },
              currentTab === 'tracker' && styles.tabLabelActive,
            ]}
          >
            Tracker
          </Text>
        </TouchableOpacity>

        {/* 3. Profile & Settings Tab */}
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => onTabChange('profile')}
          style={[
            styles.tabButton,
            currentTab === 'profile' && [
              styles.tabButtonActive,
              { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)' },
            ],
          ]}
        >
          <Ionicons
            name={currentTab === 'profile' ? 'person' : 'person-outline'}
            size={18}
            color={currentTab === 'profile' ? theme.textPrimary : theme.textMuted}
          />
          <Text
            style={[
              styles.tabLabel,
              { color: currentTab === 'profile' ? theme.textPrimary : theme.textMuted },
              currentTab === 'profile' && styles.tabLabelActive,
            ]}
          >
            Profile
          </Text>
        </TouchableOpacity>

        {/* 4. Kitchen Command Tab (Visible ONLY for Admin / Chef) */}
        {hasCommandAccess && (
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => onTabChange('admin')}
            style={[
              styles.tabButton,
              currentTab === 'admin' && [
                styles.tabButtonActive,
                { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)' },
              ],
            ]}
          >
            <View style={styles.iconWithDot}>
              <Ionicons
                name={currentTab === 'admin' ? 'hardware-chip' : 'hardware-chip-outline'}
                size={18}
                color={currentTab === 'admin' ? theme.textPrimary : theme.textMuted}
              />
              <View style={[styles.commandDot, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]} />
            </View>
            <Text
              style={[
                styles.tabLabel,
                { color: currentTab === 'admin' ? theme.textPrimary : theme.textMuted },
                currentTab === 'admin' && styles.tabLabelActive,
              ]}
            >
              Command
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 16,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  glassContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 420,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 24,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  tabButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 16,
    flex: 1,
    gap: 3,
  },
  tabButtonActive: {
    // Glass pill background highlight
  },
  iconWithDot: {
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  commandDot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    fontWeight: '800',
  },
});
