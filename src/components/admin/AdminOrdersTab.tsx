import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { ActiveOrderStatusFilter, OrdersView } from '../../types';
import { belongsInActiveOrders, belongsInPastOrders } from '../../utils/adminMetrics';
import { AdminActiveOrdersTab } from './AdminActiveOrdersTab';
import { AdminPastOrdersTab } from './AdminPastOrdersTab';
import { AdminStatusLogTab } from './AdminStatusLogTab';

export interface AdminOrdersTabProps {
  view: OrdersView;
  onViewChange: (view: OrdersView) => void;
  activeStatusFilter: ActiveOrderStatusFilter;
  onActiveStatusFilterChange: (filter: ActiveOrderStatusFilter) => void;
  /** Past opens on today's deliveries instead of this week. */
  pastDeliveredToday?: boolean;
}

/**
 * Orders: Active (paid, not yet delivered, any date), Past (delivered), or Log (every status
 * change, who made it and when; v28). An order moves to Past only when it is marked delivered,
 * as on the customer side.
 */
export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  view,
  onViewChange,
  activeStatusFilter,
  onActiveStatusFilterChange,
  pastDeliveredToday,
}) => {
  const { theme } = useTheme();
  const { orderHistory } = useCart();
  const activeCount = orderHistory.filter(belongsInActiveOrders).length;
  const pastCount = orderHistory.filter(belongsInPastOrders).length;

  const segment = (id: OrdersView, label: string, icon: keyof typeof Ionicons.glyphMap, count?: number) => {
    const isActive = view === id;
    return (
      <TouchableOpacity
        key={id}
        activeOpacity={0.85}
        onPress={() => onViewChange(id)}
        style={[
          styles.segment,
          isActive && { backgroundColor: theme.primary, borderColor: theme.primary },
        ]}
        accessibilityRole="tab"
        accessibilityState={{ selected: isActive }}
      >
        <Ionicons name={icon} size={14} color={isActive ? theme.onPrimary : theme.textSecondary} />
        <Text style={[styles.segmentText, { color: isActive ? theme.onPrimary : theme.textSecondary }]}>
          {count === undefined ? label : `${label} (${count})`}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.switcher, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        {segment('active', 'Active', 'time-outline', activeCount)}
        {segment('past', 'Past', 'archive-outline', pastCount)}
        {segment('log', 'Log', 'list-outline')}
      </View>

      {view === 'active' ? (
        <AdminActiveOrdersTab
          initialStatusFilter={activeStatusFilter}
          onStatusFilterChange={onActiveStatusFilterChange}
        />
      ) : view === 'past' ? (
        <AdminPastOrdersTab initialPeriod={pastDeliveredToday ? 'Today' : 'This Week'} />
      ) : (
        <AdminStatusLogTab />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  switcher: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 10,
    padding: 4,
    gap: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
});
