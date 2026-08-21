import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

interface FloatingCartBarProps {
  itemCount: number;
  formattedTotalZar: string;
  onReviewPress: () => void;
  deliveryDateLabel?: string;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({
  itemCount,
  formattedTotalZar,
  onReviewPress,
  deliveryDateLabel,
}) => {
  if (itemCount <= 0) return null;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={onReviewPress}
        style={styles.innerBar}
      >
        {/* Left Side: Badge + Count + Total */}
        <View style={styles.leftContent}>
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{itemCount}</Text>
          </View>
          <View style={styles.priceContainer}>
            <Text style={styles.totalPrice}>{formattedTotalZar}</Text>
            {deliveryDateLabel ? (
              <Text style={styles.dateLabel}>{deliveryDateLabel}</Text>
            ) : null}
          </View>
        </View>

        {/* Right Side: Action CTA */}
        <View style={styles.rightContent}>
          <Text style={styles.actionText}>Review Order</Text>
          <Text style={styles.slotText}>(12:00 PM Delivery)</Text>
          <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={styles.arrowIcon} />
        </View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 24 : 16,
    left: 16,
    right: 16,
    zIndex: 99,
  },
  innerBar: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  leftContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  countText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  priceContainer: {
    justifyContent: 'center',
  },
  totalPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dateLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  rightContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  slotText: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  arrowIcon: {
    marginLeft: 2,
  },
});
