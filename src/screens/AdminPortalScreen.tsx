import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { AdminTab } from '../types';
import { AdminHeader } from '../components/admin/AdminHeader';
import { DailyDispatchTab } from '../components/admin/DailyDispatchTab';
import { MenuManagementTab } from '../components/admin/MenuManagementTab';
import { CycleControlTab } from '../components/admin/CycleControlTab';
import { RevenueAnalyticsTab } from '../components/admin/RevenueAnalyticsTab';
import { CorporateWhitelistTab } from '../components/admin/CorporateWhitelistTab';
import { BroadcastNotificationsTab } from '../components/admin/BroadcastNotificationsTab';

interface AdminPortalScreenProps {
  onNavigateToMenu?: () => void;
}

export const AdminPortalScreen: React.FC<AdminPortalScreenProps> = () => {
  const { theme } = useTheme();
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dispatch');

  const role = currentUser?.role || 'admin';
  const isChef = role === 'chef';

  const handleTabPress = (tab: AdminTab) => {
    if (isChef && tab !== 'dispatch') return;
    setActiveTab(tab);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* 1. Admin & Live Clock Header */}
      <AdminHeader />

      {/* 2. Horizontal Segmented View Switcher */}
      <View style={[styles.tabBarContainer, { backgroundColor: theme.surface, borderBottomColor: theme.surfaceBorder }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarScroll}>
          {/* Tab 1: Dispatch (Chef + Admin) */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => handleTabPress('dispatch')}
            style={[
              styles.tabBtn,
              activeTab === 'dispatch' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name="cube"
              size={15}
              color={activeTab === 'dispatch' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: activeTab === 'dispatch' ? theme.primary : theme.textSecondary },
                activeTab === 'dispatch' && styles.tabBtnTextActive,
              ]}
            >
              Daily Dispatch
            </Text>
          </TouchableOpacity>

          {/* Tab 2: Menu CRUD (Admin ONLY) */}
          <TouchableOpacity
            activeOpacity={isChef ? 1 : 0.8}
            onPress={() => handleTabPress('menu')}
            style={[
              styles.tabBtn,
              isChef && styles.tabBtnDisabled,
              activeTab === 'menu' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name={isChef ? 'lock-closed' : 'restaurant'}
              size={15}
              color={isChef ? theme.textMuted : activeTab === 'menu' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: isChef ? theme.textMuted : activeTab === 'menu' ? theme.primary : theme.textSecondary },
                activeTab === 'menu' && styles.tabBtnTextActive,
              ]}
            >
              Menu CRUD {isChef && '(Admin)'}
            </Text>
          </TouchableOpacity>

          {/* Tab 3: 8-Week Cycle (Admin ONLY) */}
          <TouchableOpacity
            activeOpacity={isChef ? 1 : 0.8}
            onPress={() => handleTabPress('cycle')}
            style={[
              styles.tabBtn,
              isChef && styles.tabBtnDisabled,
              activeTab === 'cycle' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name={isChef ? 'lock-closed' : 'repeat'}
              size={15}
              color={isChef ? theme.textMuted : activeTab === 'cycle' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: isChef ? theme.textMuted : activeTab === 'cycle' ? theme.primary : theme.textSecondary },
                activeTab === 'cycle' && styles.tabBtnTextActive,
              ]}
            >
              8-Week Cycle {isChef && '(Admin)'}
            </Text>
          </TouchableOpacity>

          {/* Tab 4: Power BI Analytics (Admin ONLY) */}
          <TouchableOpacity
            activeOpacity={isChef ? 1 : 0.8}
            onPress={() => handleTabPress('analytics')}
            style={[
              styles.tabBtn,
              isChef && styles.tabBtnDisabled,
              activeTab === 'analytics' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name={isChef ? 'lock-closed' : 'bar-chart'}
              size={15}
              color={isChef ? theme.textMuted : activeTab === 'analytics' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: isChef ? theme.textMuted : activeTab === 'analytics' ? theme.primary : theme.textSecondary },
                activeTab === 'analytics' && styles.tabBtnTextActive,
              ]}
            >
              Analytics {isChef && '(Admin)'}
            </Text>
          </TouchableOpacity>

          {/* Tab 5: Corporate Whitelist (Admin ONLY) */}
          <TouchableOpacity
            activeOpacity={isChef ? 1 : 0.8}
            onPress={() => handleTabPress('accounts')}
            style={[
              styles.tabBtn,
              isChef && styles.tabBtnDisabled,
              activeTab === 'accounts' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name={isChef ? 'lock-closed' : 'business'}
              size={15}
              color={isChef ? theme.textMuted : activeTab === 'accounts' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: isChef ? theme.textMuted : activeTab === 'accounts' ? theme.primary : theme.textSecondary },
                activeTab === 'accounts' && styles.tabBtnTextActive,
              ]}
            >
              Whitelist {isChef && '(Admin)'}
            </Text>
          </TouchableOpacity>

          {/* Tab 6: Broadcast Notifications (Admin ONLY) */}
          <TouchableOpacity
            activeOpacity={isChef ? 1 : 0.8}
            onPress={() => handleTabPress('broadcasts')}
            style={[
              styles.tabBtn,
              isChef && styles.tabBtnDisabled,
              activeTab === 'broadcasts' && [
                styles.tabBtnActive,
                { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
              ],
            ]}
          >
            <Ionicons
              name={isChef ? 'lock-closed' : 'megaphone'}
              size={15}
              color={isChef ? theme.textMuted : activeTab === 'broadcasts' ? theme.primary : theme.textSecondary}
            />
            <Text
              style={[
                styles.tabBtnText,
                { color: isChef ? theme.textMuted : activeTab === 'broadcasts' ? theme.primary : theme.textSecondary },
                activeTab === 'broadcasts' && styles.tabBtnTextActive,
              ]}
            >
              Broadcasts {isChef && '(Admin)'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* 3. Render Active Tab View */}
      <View style={styles.contentContainer}>
        {activeTab === 'dispatch' && <DailyDispatchTab />}
        {activeTab === 'menu' && !isChef && <MenuManagementTab />}
        {activeTab === 'cycle' && !isChef && <CycleControlTab />}
        {activeTab === 'analytics' && !isChef && <RevenueAnalyticsTab />}
        {activeTab === 'accounts' && !isChef && <CorporateWhitelistTab />}
        {activeTab === 'broadcasts' && !isChef && <BroadcastNotificationsTab />}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  tabBarContainer: {
    borderBottomWidth: 1,
  },
  tabBarScroll: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabBtnActive: {
    borderWidth: 1,
  },
  tabBtnDisabled: {
    opacity: 0.45,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tabBtnTextActive: {
    fontWeight: '800',
  },
  contentContainer: {
    flex: 1,
  },
});
