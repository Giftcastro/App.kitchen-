import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ActiveOrderStatusFilter, OrdersNavTarget, OrdersView } from '../types';
import { AdminNavStrip, AdminRoute } from '../components/admin/AdminNavStrip';
import { AdminOverviewTab } from '../components/admin/AdminOverviewTab';
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab';
import { AdminCompaniesTab } from '../components/admin/AdminCompaniesTab';
import { AdminNotificationsTab } from '../components/admin/AdminNotificationsTab';
import { AdminMenuTab } from '../components/admin/AdminMenuTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { AdminReportsTab } from '../components/admin/AdminReportsTab';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';

export interface AdminPortalScreenProps {
  onEnterCustomerView?: () => void;
  onNavigateToMenu?: () => void;
}

const CHEF_ROUTES: AdminRoute[] = ['overview', 'orders', 'reports'];

export const AdminPortalScreen: React.FC<AdminPortalScreenProps> = ({
  onEnterCustomerView,
  onNavigateToMenu,
}) => {
  const { theme } = useTheme();
  const { signOut, currentUser } = useAuth();
  // Chefs view orders and reports and export kitchen documents. The database enforces this too.
  const isChef = currentUser?.role === 'chef';
  const [activeRoute, setActiveRoute] = useState<AdminRoute>('overview');

  // Orders tab: Active or Past, and where each opens.
  const [ordersView, setOrdersView] = useState<OrdersView>('active');
  const [statusFilter, setStatusFilter] = useState<ActiveOrderStatusFilter>('all');
  const [pastDeliveredToday, setPastDeliveredToday] = useState(false);

  // Companies tab: a company chosen on Overview opens expanded.
  const [focusCompanyId, setFocusCompanyId] = useState<string | null>(null);

  const handleNavigateToOrders = (target: OrdersNavTarget) => {
    if (target.view === 'active') {
      setStatusFilter(target.statusFilter ?? 'all');
    } else {
      setPastDeliveredToday(!!target.deliveredToday);
    }
    setOrdersView(target.view);
    setActiveRoute('orders');
  };

  const handleOpenCompany = (companyId: string) => {
    setFocusCompanyId(companyId);
    setActiveRoute('companies');
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      {/* 1. Apple Glass Central Command Admin Nav Strip with Live Clock & 8 Section Pills */}
      <AdminNavStrip
        activeRoute={activeRoute}
        allowedRoutes={isChef ? CHEF_ROUTES : undefined}
        onRouteChange={(route) => {
          // Opening a tab from the nav strip starts it fresh.
          if (route === 'orders' && activeRoute !== 'orders') {
            setOrdersView('active');
            setStatusFilter('all');
            setPastDeliveredToday(false);
          }
          if (route === 'companies') setFocusCompanyId(null);
          setActiveRoute(route);
        }}
        onEnterCustomerView={onEnterCustomerView}
        onLogout={signOut}
      />

      {/* 2. Admin Content View */}
      <View style={styles.contentContainer}>
        {activeRoute === 'overview' && (
          <AdminOverviewTab
            onNavigateToOrders={handleNavigateToOrders}
            onOpenCompany={isChef ? undefined : handleOpenCompany}
          />
        )}
        {activeRoute === 'orders' && (
          <AdminOrdersTab
            view={ordersView}
            onViewChange={(view) => {
              setOrdersView(view);
              setPastDeliveredToday(false);
            }}
            activeStatusFilter={statusFilter}
            onActiveStatusFilterChange={setStatusFilter}
            pastDeliveredToday={pastDeliveredToday}
          />
        )}
        {!isChef && activeRoute === 'companies' && <AdminCompaniesTab focusCompanyId={focusCompanyId} />}
        {!isChef && activeRoute === 'notifications' && <AdminNotificationsTab />}
        {!isChef && activeRoute === 'menu' && <AdminMenuTab />}
        {!isChef && activeRoute === 'users' && <AdminUsersTab />}
        {activeRoute === 'reports' && <AdminReportsTab />}
        {!isChef && activeRoute === 'settings' && <AdminSettingsTab />}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  contentContainer: {
    flex: 1,
  },
});
