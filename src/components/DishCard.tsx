import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MenuItem } from '../types';
import { colors } from '../theme';

interface DishCardProps {
  item: MenuItem;
  onAddPress: (item: MenuItem) => void;
  disabled?: boolean;
}

export const DishCard: React.FC<DishCardProps> = ({
  item,
  onAddPress,
  disabled = false,
}) => {
  return (
    <View style={[styles.card, disabled && styles.cardDisabled]}>
      {/* Left Column: Title, Ingredients & Tags */}
      <View style={styles.leftColumn}>
        <Text style={styles.title}>{item.name}</Text>
        <Text style={styles.description}>{item.description}</Text>

        <Text style={styles.ingredientsLabel}>
          <Text style={styles.ingredientsPrefix}>Ingredients: </Text>
          {item.ingredients}
        </Text>

        {/* Dietary Tag Badges */}
        {item.dietaryTags && item.dietaryTags.length > 0 && (
          <View style={styles.tagsRow}>
            {item.dietaryTags.map((tag) => (
              <View key={tag} style={styles.tagBadge}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Right Column: Price & Add Button */}
      <View style={styles.rightColumn}>
        <Text style={styles.price}>R {item.price.toFixed(2)}</Text>

        <TouchableOpacity
          activeOpacity={0.7}
          disabled={disabled}
          onPress={() => onAddPress(item)}
          style={[styles.addButton, disabled && styles.addButtonDisabled]}
        >
          <Ionicons
            name="add"
            size={22}
            color={disabled ? colors.buttonDisabledText : '#FFFFFF'}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  cardDisabled: {
    opacity: 0.6,
    borderColor: '#20242D',
  },
  leftColumn: {
    flex: 1,
    paddingRight: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 22,
    marginBottom: 4,
  },
  description: {
    fontSize: 13,
    fontWeight: '400',
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 6,
  },
  ingredientsLabel: {
    fontSize: 12,
    fontWeight: '400',
    color: colors.textMuted,
    lineHeight: 16,
    marginBottom: 8,
  },
  ingredientsPrefix: {
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagBadge: {
    backgroundColor: colors.tagBackground,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.tagBorder,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.tagText,
  },
  rightColumn: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 78,
  },
  price: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
    marginBottom: 10,
    letterSpacing: -0.3,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  addButtonDisabled: {
    backgroundColor: colors.buttonDisabled,
    shadowOpacity: 0,
    elevation: 0,
  },
});
