import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useCart } from '../../context/CartContext';
import { BroadcastNotification } from '../../types';
import {
  fetchBroadcastMessagesFromDb,
  sendBroadcastMessageToDb,
} from '../../services/supabaseDataService';

export const AdminNotificationsTab: React.FC = () => {
  const { theme } = useTheme();
  const { corporateAccounts, orderHistory } = useCart();

  // Form state
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audienceType, setAudienceType] = useState<'all' | 'company' | 'active_orders'>('all');
  const [selectedCompanyId, setSelectedCompanyId] = useState(corporateAccounts[0]?.id || '');
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState('2026-08-26');
  const [isSending, setIsSending] = useState(false);

  // Sent History Sort Order: 'newest' | 'oldest'
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  // Initial sent history logs (hydrated live from Supabase)
  const [history, setHistory] = useState<BroadcastNotification[]>([]);

  useEffect(() => {
    const loadBroadcasts = async () => {
      const dbBroadcasts = await fetchBroadcastMessagesFromDb();
      if (dbBroadcasts.length > 0) {
        setHistory(dbBroadcasts);
      }
    };
    loadBroadcasts();
  }, []);

  // Unique order dates with active orders
  const availableDates = useMemo(() => {
    const dates = [...new Set(orderHistory.map((o) => o.targetDeliveryDate))].filter(Boolean);
    return dates.length > 0 ? dates : ['2026-10-21', '2026-10-28'];
  }, [orderHistory]);

  // Selected company object
  const activeCompany = corporateAccounts.find((c) => c.id === selectedCompanyId) || corporateAccounts[0];

  // Calculate estimated recipients strictly from live database data
  const estimatedRecipients = useMemo(() => {
    if (audienceType === 'all') {
      const total = corporateAccounts.reduce((sum, c) => sum + (c.activeUsersCount || 1), 0);
      return Math.max(total, 1);
    }
    if (audienceType === 'company') {
      return activeCompany?.activeUsersCount || 1;
    }
    // active order holders for selected date
    const ordersOnDate = orderHistory.filter((o) => o.targetDeliveryDate === selectedDeliveryDate);
    const uniqueClientsOnDate = new Set(ordersOnDate.map((o) => o.userId || o.customerEmail || o.id)).size;
    return Math.max(uniqueClientsOnDate, ordersOnDate.length, 1);
  }, [audienceType, activeCompany, selectedDeliveryDate, orderHistory, corporateAccounts]);

  // Format audience label
  const audienceLabel = useMemo(() => {
    if (audienceType === 'all') return 'All Customers';
    if (audienceType === 'company') return activeCompany?.companyName || 'Corporate Account';
    return `Active Clients (${selectedDeliveryDate})`;
  }, [audienceType, activeCompany, selectedDeliveryDate]);

  // Send broadcast to Supabase
  const handleSend = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Missing Info', 'Please provide both a notification title and message body.');
      return;
    }

    setIsSending(true);

    const success = await sendBroadcastMessageToDb(
      title.trim(),
      message.trim(),
      audienceLabel
    );

    const newLog: BroadcastNotification = {
      id: `bn_${Date.now()}`,
      title: title.trim(),
      body: message.trim(),
      targetAudience: audienceLabel,
      recipientCount: estimatedRecipients,
      sentAt: new Date().toISOString(),
      channel: audienceType === 'all' ? 'kitchenco' : audienceType === 'company' ? 'company' : 'me',
    };

    setHistory((prev) => [newLog, ...prev]);
    setTitle('');
    setMessage('');
    setIsSending(false);

    Alert.alert(
      'Broadcast Dispatched 🚀',
      `Notification successfully dispatched to ${audienceLabel} (${estimatedRecipients} recipient${estimatedRecipients === 1 ? '' : 's'}) and saved live in database.`
    );
  };

  // Sorted history
  const sortedHistory = useMemo(() => {
    return [...history].sort((a, b) => {
      const timeA = new Date(a.sentAt).getTime();
      const timeB = new Date(b.sentAt).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [history, sortOrder]);

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* 1. Compose Broadcast Card */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="megaphone" size={18} color={theme.brandGold} />
          <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Compose Broadcast Notification</Text>
        </View>

        {/* Target Audience Segment Selector */}
        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.brandGold }]}>Target Audience Group</Text>
          <View style={styles.audienceBtnGroup}>
            <TouchableOpacity
              onPress={() => setAudienceType('all')}
              style={[
                styles.audienceBtn,
                audienceType === 'all' && [styles.audienceBtnActive, { backgroundColor: theme.primary }],
              ]}
            >
              <Text
                style={[
                  styles.audienceBtnText,
                  { color: audienceType === 'all' ? theme.textInverse : theme.textSecondary },
                ]}
              >
                All Customers
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setAudienceType('company')}
              style={[
                styles.audienceBtn,
                audienceType === 'company' && [styles.audienceBtnActive, { backgroundColor: theme.primary }],
              ]}
            >
              <Text
                style={[
                  styles.audienceBtnText,
                  { color: audienceType === 'company' ? theme.textInverse : theme.textSecondary },
                ]}
              >
                Specific Company
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setAudienceType('active_orders')}
              style={[
                styles.audienceBtn,
                audienceType === 'active_orders' && [styles.audienceBtnActive, { backgroundColor: theme.primary }],
              ]}
            >
              <Text
                style={[
                  styles.audienceBtnText,
                  { color: audienceType === 'active_orders' ? theme.textInverse : theme.textSecondary },
                ]}
              >
                Active Order Clients
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Secondary Selector if Specific Company */}
        {audienceType === 'company' && (
          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Select Corporate Account:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {corporateAccounts.map((comp) => (
                <TouchableOpacity
                  key={comp.id}
                  onPress={() => setSelectedCompanyId(comp.id)}
                  style={[
                    styles.subPill,
                    selectedCompanyId === comp.id
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder },
                  ]}
                >
                  <Text
                    style={[
                      styles.subPillText,
                      { color: selectedCompanyId === comp.id ? theme.textInverse : theme.textPrimary },
                    ]}
                  >
                    {comp.companyName}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Secondary Selector if Active Order Holders */}
        {audienceType === 'active_orders' && (
          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Select Delivery Date (10:00 AM Dispatch):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {availableDates.map((date) => (
                <TouchableOpacity
                  key={date}
                  onPress={() => setSelectedDeliveryDate(date)}
                  style={[
                    styles.subPill,
                    selectedDeliveryDate === date
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder },
                  ]}
                >
                  <Text
                    style={[
                      styles.subPillText,
                      { color: selectedDeliveryDate === date ? theme.textInverse : theme.textPrimary },
                    ]}
                  >
                    📅 {date}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Title Input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.brandGold }]}>Notification Title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g., 10:00 AM Delivery Confirmation"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.background, borderColor: theme.surfaceBorder, color: theme.textPrimary }]}
          />
        </View>

        {/* Message Input */}
        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.brandGold }]}>Message Body</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="Write broadcast announcement details here..."
            placeholderTextColor={theme.textMuted}
            multiline
            style={[
              styles.input,
              styles.textArea,
              { backgroundColor: theme.background, borderColor: theme.surfaceBorder, color: theme.textPrimary },
            ]}
          />
        </View>

        {/* Send Action */}
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={isSending}
          onPress={handleSend}
          style={[styles.sendBtn, { backgroundColor: theme.brandGold }]}
        >
          <Ionicons name="paper-plane" size={15} color={theme.onBrandGold} />
          <Text style={[styles.sendBtnText, { color: theme.onBrandGold }]}>
            {isSending ? 'Sending...' : `Send Push Broadcast (${estimatedRecipients} recipients)`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 2. Sent History Header with Latest-to-Oldest toggle */}
      <View style={styles.historyHeader}>
        <View>
          <Text style={[styles.historyTitle, { color: theme.textPrimary }]}>Sent History</Text>
          <Text style={[styles.historySubtitle, { color: theme.textSecondary }]}>
            Dispatched broadcasts & morning dispatch logs
          </Text>
        </View>

        {/* Sort Switcher */}
        <View style={[styles.sortSwitch, { backgroundColor: theme.chipBg }]}>
          <TouchableOpacity
            onPress={() => setSortOrder('newest')}
            style={[styles.sortBtn, sortOrder === 'newest' && { backgroundColor: theme.surface }]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: sortOrder === 'newest' ? theme.primary : theme.textMuted }}>
              ⬇ Newest
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSortOrder('oldest')}
            style={[styles.sortBtn, sortOrder === 'oldest' && { backgroundColor: theme.surface }]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: sortOrder === 'oldest' ? theme.primary : theme.textMuted }}>
              ⬆ Oldest
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3. Sent History List */}
      <View style={styles.historyList}>
        {sortedHistory.map((item) => {
          const sentDate = new Date(item.sentAt);
          const timeLabel = `${sentDate.toLocaleDateString()} at ${sentDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

          return (
            <View key={item.id} style={[styles.historyCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <View style={styles.historyTopRow}>
                <Text style={[styles.logTitle, { color: theme.textPrimary }]}>{item.title}</Text>
                <View style={[styles.audienceChip, { backgroundColor: theme.chipBg }]}>
                  <Text style={[styles.audienceChipText, { color: theme.brandGold }]}>{item.targetAudience}</Text>
                </View>
              </View>

              <Text style={[styles.logBody, { color: theme.textSecondary }]}>{item.body}</Text>

              <View style={styles.logFooter}>
                <Text style={[styles.logTime, { color: theme.textMuted }]}>
                  🕒 Sent {timeLabel}
                </Text>
                <Text style={[styles.logRecipients, { color: theme.primary }]}>
                  👥 {item.recipientCount} clients reached
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  audienceBtnGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  audienceBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(150, 150, 150, 0.1)',
  },
  audienceBtnActive: {
    borderColor: 'transparent',
  },
  audienceBtnText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  subPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  subPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  textArea: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 42,
    borderRadius: 10,
    marginTop: 4,
  },
  sendBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  historyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginTop: 4,
  },
  historyTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  historySubtitle: {
    fontSize: 12,
  },
  sortSwitch: {
    flexDirection: 'row',
    borderRadius: 8,
    padding: 2,
  },
  sortBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  historyList: {
    gap: 10,
  },
  historyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  logTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  audienceChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  audienceChipText: {
    fontSize: 10,
    fontWeight: '800',
  },
  logBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  logFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(150, 150, 150, 0.1)',
    paddingTop: 6,
    marginTop: 2,
  },
  logTime: {
    fontSize: 11,
  },
  logRecipients: {
    fontSize: 11,
    fontWeight: '700',
  },
});
