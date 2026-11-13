import React, { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { OrderHistoryItem } from '../types';
import { canSendRating, ratingDeadline, ratingNeedsComment, ratingState } from '../utils/ratings';

interface OrderRatingCardProps {
  order: OrderHistoryItem;
  onSubmit: (stars: number, comment: string) => Promise<void>;
}

const STAR_COLOR = '#F59E0B';

const formatDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
};

/**
 * Rate a delivered order once. 4-5 stars send straight away; 1-3 stars need a comment.
 * After sending, the rating is shown read-only.
 */
export const OrderRatingCard: React.FC<OrderRatingCardProps> = ({ order, onSubmit }) => {
  const { theme } = useTheme();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [isSending, setIsSending] = useState(false);

  const state = ratingState(order);
  if (state === 'not_eligible') return null;

  const cardStyle = [styles.card, { backgroundColor: theme.chipBg, borderColor: theme.surfaceBorder }];

  const renderStars = (value: number, onPress?: (n: number) => void) => (
    <View style={styles.starsRow} accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onPress ? (
          <TouchableOpacity
            key={n}
            onPress={() => onPress(n)}
            activeOpacity={0.65}
            hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
            style={styles.starHit}
            accessibilityRole="button"
            accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          >
            <Ionicons name={n <= value ? 'star' : 'star-outline'} size={24} color={n <= value ? STAR_COLOR : theme.textMuted} />
          </TouchableOpacity>
        ) : (
          <Ionicons key={n} name={n <= value ? 'star' : 'star-outline'} size={18} color={n <= value ? STAR_COLOR : theme.textMuted} />
        )
      )}
    </View>
  );

  if (state === 'rated') {
    return (
      <View style={cardStyle}>
        <View style={styles.headerRow}>
          <Text style={[styles.label, { color: theme.textPrimary }]}>Your rating</Text>
          {renderStars(order.rating!.rating)}
        </View>
        {order.rating?.feedback ? (
          <Text style={[styles.comment, { color: theme.textPrimary }]}>&quot;{order.rating.feedback}&quot;</Text>
        ) : null}
        <View style={styles.lockedRow}>
          <Ionicons name="lock-closed" size={11} color={theme.textMuted} />
          <Text style={[styles.hint, { color: theme.textMuted }]}>Sent to the kitchen. Ratings can&apos;t be changed.</Text>
        </View>
      </View>
    );
  }

  if (state === 'closed') {
    return (
      <View style={[cardStyle, styles.lockedRow]}>
        <Ionicons name="time-outline" size={13} color={theme.textMuted} />
        <Text style={[styles.hint, { color: theme.textMuted }]}>
          Ratings closed on {formatDay(ratingDeadline(order.targetDeliveryDate!))}, 14 days after delivery.
        </Text>
      </View>
    );
  }

  const needsComment = ratingNeedsComment(stars);
  const ready = canSendRating(stars, comment);

  const handleSend = async () => {
    if (!ready || isSending) return;
    setIsSending(true);
    try {
      await onSubmit(stars, comment.trim());
    } catch (e: any) {
      Alert.alert('Rating Not Sent', e?.message || 'Your rating could not be sent. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={cardStyle}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: theme.textPrimary }]}>Rate your meal</Text>
        {renderStars(stars, setStars)}
      </View>

      {stars > 0 && (
        <View style={styles.form}>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder={needsComment ? 'Tell the kitchen what went wrong (required)' : 'Add a comment (optional)'}
            placeholderTextColor={theme.textMuted}
            multiline
            maxLength={1000}
            style={[
              styles.input,
              { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder, color: theme.textPrimary },
            ]}
          />
          <View style={styles.actions}>
            <Text style={[styles.hint, styles.flex, { color: theme.textMuted }]}>
              {needsComment && !comment.trim()
                ? 'A comment is needed for 3 stars or fewer.'
                : 'Once sent, your rating can’t be changed.'}
            </Text>
            <TouchableOpacity
              onPress={handleSend}
              disabled={!ready || isSending}
              style={[styles.send, { backgroundColor: theme.primary, opacity: ready ? 1 : 0.45 }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !ready || isSending }}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={theme.onPrimary} />
              ) : (
                <Text style={[styles.sendText, { color: theme.onPrimary }]}>Send rating</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={[styles.hint, { color: theme.textMuted }]}>
        You can rate until {formatDay(ratingDeadline(order.targetDeliveryDate!))}.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    rowGap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  starHit: {
    padding: 4,
  },
  comment: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hint: {
    fontSize: 11,
  },
  flex: {
    flex: 1,
  },
  form: {
    gap: 8,
  },
  input: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  send: {
    minWidth: 110,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  sendText: {
    fontWeight: '700',
    fontSize: 12,
  },
});
