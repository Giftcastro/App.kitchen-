import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { SearchInput } from '../SearchInput';
import { fetchOrderStatusLogFromDb } from '../../services/supabaseDataService';
import {
  describeActor,
  describeStatusChange,
  filterStatusLog,
  formatLogTime,
  StatusLogEntry,
} from '../../utils/statusLog';
import { formatDeliveryDay } from '../../utils/kitchenMessages';

const PERIODS = [
  { key: 'today', label: 'Today', days: 0 },
  { key: 'week', label: '7 days', days: 7 },
  { key: 'month', label: '30 days', days: 30 },
] as const;
type PeriodKey = (typeof PERIODS)[number]['key'];

/** Start of the period in UTC, counted from midnight SAST (UTC+2, no daylight saving). */
export function periodStartIso(days: number, now: Date = new Date()): string {
  const sast = new Date(now.getTime() + 2 * 3600000);
  const midnightSast = Date.UTC(sast.getUTCFullYear(), sast.getUTCMonth(), sast.getUTCDate()) - 2 * 3600000;
  return new Date(midnightSast - days * 86400000).toISOString();
}

/**
 * Admin > Orders > Log: every change of an order's status, who made it and when (v28).
 * Read only, for admins and kitchen staff alike. The database writes it; nobody can edit it.
 */
export const AdminStatusLogTab: React.FC = () => {
  const { theme } = useTheme();
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<StatusLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const days = PERIODS.find((p) => p.key === period)!.days;
    const result = await fetchOrderStatusLogFromDb(periodStartIso(days));
    setFailed(result === null);
    setEntries(result || []);
    setLoading(false);
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => filterStatusLog(entries, search), [entries, search]);

  const renderEntry = ({ item }: { item: StatusLogEntry }) => (
    <View
      testID={`status-log-${item.id}`}
      style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
    >
      <View style={styles.rowTop}>
        <Text style={[styles.orderNumber, { color: theme.textPrimary }]}>{item.orderNumber || 'Order removed'}</Text>
        <Text style={[styles.time, { color: theme.textMuted }]}>{formatLogTime(item.changedAt)}</Text>
      </View>
      <Text style={[styles.change, { color: theme.textPrimary }]}>{describeStatusChange(item)}</Text>
      <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={2}>
        {describeActor(item)}
        {item.companyName ? ` • ${item.companyName}` : ''}
        {item.deliveryDate ? ` • for ${formatDeliveryDay(item.deliveryDate)}` : ''}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.controls}>
        <View style={[styles.periods, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          {PERIODS.map((p) => {
            const active = p.key === period;
            return (
              <TouchableOpacity
                key={p.key}
                testID={`status-log-period-${p.key}`}
                onPress={() => setPeriod(p.key)}
                style={[styles.period, active && { backgroundColor: theme.primary }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.periodText, { color: active ? theme.onPrimary : theme.textSecondary }]}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TouchableOpacity
          testID="status-log-refresh"
          onPress={load}
          style={[styles.refresh, { borderColor: theme.surfaceBorder }]}
          accessibilityLabel="Refresh the log"
        >
          <Ionicons name="refresh" size={18} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>
      <View style={styles.search}>
        <SearchInput
          value={search}
          onChangeText={setSearch}
          onClear={() => setSearch('')}
          placeholder="Order number, company or person"
        />
      </View>

      {loading ? (
        <ActivityIndicator style={styles.loading} color={theme.primary} />
      ) : failed ? (
        <Text style={[styles.empty, { color: theme.error }]}>The log could not be loaded. Press refresh to try again.</Text>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(e) => String(e.id)}
          renderItem={renderEntry}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={[styles.count, { color: theme.textMuted }]}>
              {shown.length} {shown.length === 1 ? 'change' : 'changes'}
              {entries.length >= 500 ? ' (newest 500)' : ''}
            </Text>
          }
          ListEmptyComponent={
            <Text style={[styles.empty, { color: theme.textSecondary }]}>
              {search ? 'Nothing matches that search.' : 'No order changed status in this period.'}
            </Text>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 10 },
  periods: { flex: 1, flexDirection: 'row', padding: 4, gap: 4, borderRadius: 12, borderWidth: 1 },
  period: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  periodText: { fontSize: 12, fontWeight: '700' },
  refresh: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  search: { marginHorizontal: 16, marginTop: 8 },
  loading: { marginTop: 32 },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 8 },
  count: { fontSize: 12, fontWeight: '600', marginVertical: 8 },
  row: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 4 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: { fontSize: 13, fontWeight: '800' },
  time: { fontSize: 12, fontWeight: '600' },
  change: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12, fontWeight: '500' },
  empty: { textAlign: 'center', marginTop: 32, fontSize: 13, fontWeight: '600', paddingHorizontal: 24 },
});
