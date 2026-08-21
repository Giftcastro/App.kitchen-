import React from 'react';
import { View, Text, ImageBackground, StyleSheet } from 'react-native';
import { MenuCategory, MenuItem } from '../types';
import { DishCard } from './DishCard';
import { colors } from '../theme';

interface CategorySectionProps {
  category: MenuCategory;
  items: MenuItem[];
  onAddItem: (item: MenuItem) => void;
  disabled?: boolean;
}

export const CategorySection: React.FC<CategorySectionProps> = ({
  category,
  items,
  onAddItem,
  disabled = false,
}) => {
  if (!items || items.length === 0) return null;

  return (
    <View style={styles.container}>
      {/* Category Hero Banner */}
      <View style={styles.bannerContainer}>
        <ImageBackground
          source={{ uri: category.heroImage }}
          style={styles.bannerImage}
          imageStyle={styles.bannerImageInner}
        >
          <View style={styles.gradientOverlay}>
            <View style={styles.titleBadge}>
              <Text style={styles.categoryTitle}>{category.name}</Text>
              <Text style={styles.itemCountText}>
                {items.length} {items.length === 1 ? 'Dish' : 'Dishes'} Available
              </Text>
            </View>
          </View>
        </ImageBackground>
      </View>

      {/* Dish Items */}
      <View style={styles.itemsList}>
        {items.map((item) => (
          <DishCard
            key={item.id}
            item={item}
            onAddPress={onAddItem}
            disabled={disabled}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 12,
  },
  bannerContainer: {
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  bannerImage: {
    width: '100%',
    height: 110,
    justifyContent: 'flex-end',
  },
  bannerImageInner: {
    borderRadius: 18,
  },
  gradientOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 18, 18, 0.55)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  titleBadge: {
    backgroundColor: 'rgba(26, 29, 36, 0.88)',
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  categoryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  itemCountText: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 2,
  },
  itemsList: {
    marginTop: 4,
  },
});
