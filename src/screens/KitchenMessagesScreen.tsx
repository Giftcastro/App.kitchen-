import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { SubPageHeader } from '../components/SubPageHeader';
import {
  AppLink,
  MessageScope,
  formatDeliveryDay,
  formatMessageTime,
  messageLink,
  messageRecipient,
} from '../utils/kitchenMessages';

interface KitchenMessagesScreenProps {
  onBack: () => void;
  /** Opens an order (or a day's orders) in Orders. */
  onOpenLink: (link: AppLink) => void;
  /** A message to scroll to and open, from a tapped notification. */
  focusMessageId?: string;
}

const SCOPE_ICON: Record<MessageScope, keyof typeof Ionicons.glyphMap> = {
  kitchenco: 'megaphone-outline',
  company: 'business-outline',
  order_date: 'calendar-outline',
  personal: 'person-outline',
};

/**
 * Kitchen Messages: every message from the kitchen in one list, newest first. Each says
 * who it was sent to. A message about an order opens that order; any other message
 * opens in place to show all of its text.
 */
export const KitchenMessagesScreen: React.FC<KitchenMessagesScreenProps> = ({
  onBack,
  onOpenLink,
  focusMessageId,
}) => {
  const { theme } = useTheme();
  const { currentUser, updateUserProfile } = useAuth();
  const {
    broadcastMessages,
    readBroadcastIds,
    markBroadcastsAsRead,
    refreshBroadcasts,
    orderHistory,
    corporateAccounts,
  } = useCart();

  const isStaff = currentUser?.role === 'admin' || currentUser?.role === 'chef';
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusMessageId ? [focusMessageId] : []));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Which messages were new when the page opened. They keep their "New" mark while it
  // stays open, even though opening it marks everything read.
  const [newIds] = useState<Set<string>>(
    () => new Set(broadcastMessages.filter((m) => !readBroadcastIds.includes(m.id)).map((m) => m.id))
  );
  useEffect(() => {
    markBroadcastsAsRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broadcastMessages.length]);

  // Scroll to a message opened from a notification.
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const positions = useRef<Record<string, number>>({});
  const [hasScrolled, setHasScrolled] = useState<boolean>(false);
  useEffect(() => {
    if (!focusMessageId) return;
    setExpanded((prev) => new Set(prev).add(focusMessageId));
    setHasScrolled(false);
  }, [focusMessageId]);
  const onCardLayout = (id: string, y: number) => {
    positions.current[id] = y;
    if (id === focusMessageId && !hasScrolled) {
      setHasScrolled(true);
      setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), 50);
    }
  };

  const userCompany =
    corporateAccounts.find(
      (c) => c.id === currentUser?.companyId || (currentUser?.companyName && c.companyName === currentUser.companyName)
    ) || corporateAccounts[0];

  const messages = useMemo(
    () =>
      [...broadcastMessages]
        .sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)))
        .map((msg) => ({ msg, recipient: messageRecipient(msg), link: messageLink(msg, orderHistory) })),
    [broadcastMessages, orderHistory]
  );

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const onRefresh = async () => {
    setIsRefreshing(true);
    await refreshBroadcasts();
    setIsRefreshing(false);
  };

  const handleSimulateCompany = async (companyId: string) => {
    const target = corporateAccounts.find((c) => c.id === companyId);
    if (!target) return;
    const defaultLoc = target.locations[0] || 'Head Office Reception';
    await updateUserProfile({
      companyId: target.id,
      companyName: target.companyName,
      locationName: defaultLoc,
      buildingName: defaultLoc,
      deliveryFloor: defaultLoc,
    });
    await refreshBroadcasts();
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <SubPageHeader
        title="Kitchen Messages"
        subtitle="One-way operational updates from head kitchen"
        onBack={onBack}
      />

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {isStaff && (
          <View style={[styles.staffNote, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }]}>
            <Text style={[styles.staffNoteTitle, { color: theme.brandGold }]}>ADMIN PREVIEW: COMPANY INBOX</Text>
            <Text style={[styles.staffNoteText, { color: theme.textMuted }]}>
              Shows KitchenCo messages and those for the company you pick. Messages to one customer stay private; see
              them in Admin › Notifications.
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.companyChips}>
              {corporateAccounts.map((comp) => {
                const active = userCompany?.id === comp.id;
                return (
                  <TouchableOpacity
                    key={comp.id}
                    onPress={() => handleSimulateCompany(comp.id)}
                    style={[
                      styles.companyChip,
                      {
                        backgroundColor: active ? theme.primary : theme.surface,
                        borderColor: active ? theme.primary : theme.surfaceBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.companyChipText, { color: active ? theme.textInverse : theme.textSecondary }]}>
                      {comp.companyName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.chipBg }]}>
              <Ionicons name="chatbubbles-outline" size={34} color={theme.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>No messages yet</Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              Delivery updates and news from the kitchen will appear here.
            </Text>
          </View>
        ) : (
          messages.map(({ msg, recipient, link }) => {
            const isOpen = expanded.has(msg.id);
            const isFocused = msg.id === focusMessageId;
            const isNew = newIds.has(msg.id);
            const linkLabel =
              link && link.view === 'orders'
                ? link.orderId
                  ? 'View this order'
                  : `View orders for ${formatDeliveryDay(link.deliveryDate || '')}`
                : null;
            return (
              <TouchableOpacity
                key={msg.id}
                testID={`kitchen-message-${msg.id}`}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityHint={link ? 'Opens the order this message is about' : 'Shows the whole message'}
                onLayout={(e) => onCardLayout(msg.id, e.nativeEvent.layout.y)}
                onPress={() => (link ? onOpenLink(link) : toggle(msg.id))}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.surface,
                    borderColor: isFocused ? theme.primary : theme.surfaceBorder,
                    borderWidth: isFocused ? 1.5 : 1,
                  },
                ]}
              >
                <View style={styles.headerRow}>
                  <View style={[styles.scopeIcon, { backgroundColor: theme.primaryMuted }]}>
                    <Ionicons name={SCOPE_ICON[recipient.scope]} size={16} color={theme.primary} />
                  </View>
                  <View style={styles.headerText}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={isOpen ? undefined : 2}>
                        {msg.title}
                      </Text>
                      {isNew && (
                        <View style={[styles.newPill, { backgroundColor: theme.error }]}>
                          <Text style={styles.newPillText}>New</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.time, { color: theme.textMuted }]}>{formatMessageTime(msg.sentAt)}</Text>
                  </View>
                </View>

                <View style={[styles.toRow, { backgroundColor: theme.chipBg }]}>
                  <Text style={[styles.toLabel, { color: theme.textMuted }]}>To:</Text>
                  <Text style={[styles.toValue, { color: theme.textPrimary }]} numberOfLines={2}>
                    {recipient.label}
                  </Text>
                </View>

                <Text
                  style={[styles.body, { color: theme.textSecondary }]}
                  numberOfLines={isOpen || link ? undefined : 3}
                >
                  {msg.body}
                </Text>

                {linkLabel ? (
                  <View style={styles.linkRow}>
                    <Ionicons name="receipt-outline" size={14} color={theme.primary} />
                    <Text style={[styles.linkText, { color: theme.primary }]}>{linkLabel}</Text>
                    <Ionicons name="chevron-forward" size={14} color={theme.primary} />
                  </View>
                ) : msg.body.length > 140 ? (
                  <Text style={[styles.moreText, { color: theme.textMuted }]}>{isOpen ? 'Show less' : 'Show more'}</Text>
                ) : null}
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 110,
    gap: 10,
  },
  staffNote: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  staffNoteTitle: { fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  staffNoteText: { fontSize: 11, lineHeight: 15 },
  companyChips: { gap: 6, paddingTop: 2 },
  companyChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1 },
  companyChipText: { fontSize: 11, fontWeight: '700' },
  card: {
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  scopeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerText: { flex: 1, minWidth: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  title: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '700' },
  newPill: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8, flexShrink: 0, marginTop: 1 },
  newPillText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  time: { fontSize: 11, marginTop: 2 },
  toRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  toLabel: { fontSize: 11, fontWeight: '700' },
  toValue: { flexShrink: 1, fontSize: 11, fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 18 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  linkText: { fontSize: 12, fontWeight: '700' },
  moreText: { fontSize: 11, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 24 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  emptyText: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
});
