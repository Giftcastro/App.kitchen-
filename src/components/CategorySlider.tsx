import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MenuCategory } from '../types';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';

interface CategorySliderProps {
  categories: MenuCategory[];
  selectedCategoryId: string; // 'all' or category.id
  onSelectCategory: (categoryId: string) => void;
}

export const CategorySlider: React.FC<CategorySliderProps> = ({
  categories,
  selectedCategoryId,
  onSelectCategory,
}) => {
  const { theme } = useTheme();

  const renderTab = (id: string, label: string) => {
    const isActive = selectedCategoryId === id;
    return (
      <TouchableOpacity
        key={id}
        activeOpacity={0.75}
        onPress={() => onSelectCategory(id)}
        style={styles.tabItem}
        accessibilityRole="tab"
        accessibilityState={{ selected: isActive }}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.tabText,
            { color: theme.textSecondary, fontFamily: typography.bodyBold },
            isActive && { color: theme.textPrimary },
          ]}
        >
          {label}
        </Text>
        {isActive && <View style={[styles.activeIndicatorBar, { backgroundColor: theme.primary }]} />}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { borderBottomColor: theme.surfaceBorder }]}>
      {/* "All" stays put while the categories scroll sideways beside it. */}
      <View style={[styles.pinned, { borderRightColor: theme.surfaceBorder }]}>{renderTab('all', 'All')}</View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scroller}
      >
        {categories.map((category) => renderTab(category.id, category.name))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingVertical: 2,
    marginBottom: 8,
  },
  pinned: {
    paddingLeft: 16,
    paddingRight: 10,
    borderRightWidth: 1,
  },
  scroller: {
    flex: 1,
  },
  scrollContent: {
    paddingLeft: 12,
    paddingRight: 16,
    gap: 12,
    alignItems: 'center',
  },
  tabItem: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: 0.3,
  },
  activeIndicatorBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
    borderRadius: 1.5,
  },
});
