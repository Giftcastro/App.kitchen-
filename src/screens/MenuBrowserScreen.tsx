import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  StatusBar,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useDeliveryCalendar } from '../hooks/useDeliveryCalendar';
import { SearchInput } from '../components/SearchInput';
import { DateSelector } from '../components/DateSelector';
import { CutoffBanner } from '../components/CutoffBanner';
import { MenuSegmentToggle } from '../components/MenuSegmentToggle';
import { CategorySection } from '../components/CategorySection';
import { AllergyModal } from '../components/AllergyModal';
import { FloatingCartBar } from '../components/FloatingCartBar';
import { CartModal } from '../components/CartModal';
import { MenuItem, MenuType } from '../types';

interface MenuBrowserScreenProps {
  onNavigateToCheckout?: () => void;
  onNavigateToProfile?: () => void;
}

export const MenuBrowserScreen: React.FC<MenuBrowserScreenProps> = ({
  onNavigateToCheckout,
}) => {
  const { theme, isDark } = useTheme();
  const {
    addItem,
    updateQuantity,
    removeItem,
    clearCartForDate,
    isCartModalOpen,
    openCartModal,
    closeCartModal,
    getActiveDateTotals,
    activeDateCartItems,
    menuItems,
    categories: allCategories,
  } = useCart();

  const {
    deliveryDates,
    selectedDate,
    setSelectedDate,
    selectedDateOption,
    isOrderable,
  } = useDeliveryCalendar();

  const [activeMenuType, setActiveMenuType] = useState<MenuType>('standard');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDishForModal, setSelectedDishForModal] = useState<MenuItem | null>(null);
  const [isAllergyModalVisible, setIsAllergyModalVisible] = useState<boolean>(false);

  // Cart summary for the active selected delivery date
  const dateTotals = getActiveDateTotals(selectedDate);
  const dateItems = activeDateCartItems(selectedDate);

  // Filter categories matching active menu type
  const categories = useMemo(() => {
    return allCategories.filter((cat) => cat.menuType === activeMenuType).sort(
      (a, b) => a.displayOrder - b.displayOrder
    );
  }, [allCategories, activeMenuType]);

  // Real-time client-side search across name, description, ingredients, and category
  const filteredCategoriesWithDishes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return categories
      .map((category) => {
        const categoryMatches = category.name.toLowerCase().includes(query);

        const matchingDishes = menuItems.filter((dish) => {
          if (dish.categoryId !== category.id || dish.menuType !== activeMenuType || !dish.isAvailable) {
            return false;
          }
          if (!query) return true;

          return (
            categoryMatches ||
            dish.name.toLowerCase().includes(query) ||
            dish.description.toLowerCase().includes(query) ||
            dish.ingredients.toLowerCase().includes(query) ||
            dish.dietaryTags.some((tag) => tag.toLowerCase().includes(query))
          );
        });

        return {
          category,
          dishes: matchingDishes,
        };
      })
      .filter((group) => group.dishes.length > 0);
  }, [categories, menuItems, activeMenuType, searchQuery]);

  const totalMatchingDishesCount = useMemo(() => {
    return filteredCategoriesWithDishes.reduce((acc, g) => acc + g.dishes.length, 0);
  }, [filteredCategoriesWithDishes]);

  const handleOpenAddModal = (item: MenuItem) => {
    if (!isOrderable) {
      Alert.alert(
        'Ordering Locked',
        'Ordering for this delivery date is closed due to the 48-hour 10:00 AM SAST cutoff or public holiday.'
      );
      return;
    }
    setSelectedDishForModal(item);
    setIsAllergyModalVisible(true);
  };

  const handleConfirmAddToCart = (item: MenuItem, quantity: number, notes: string) => {
    addItem(item, quantity, notes, selectedDate);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />

      {/* 1. Top Bar: Logo Centered + Cart Icon on Top Right */}
      <View style={[styles.topBar, { backgroundColor: theme.background, borderBottomColor: theme.surfaceBorder }]}>
        <View style={styles.topBarLeftSpacer} />

        {/* Center: Brand Logo & Title */}
        <View style={styles.centerBrandWrapper}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
          <Text style={[styles.headerBrandText, { color: theme.textPrimary }]}>Kitchen Co.</Text>
        </View>

        {/* Right: Cart Icon with Active Quantity Badge */}
        <TouchableOpacity
          onPress={onNavigateToCheckout || openCartModal}
          style={[styles.cartIconBtn, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="cart-outline" size={20} color={theme.textPrimary} />
          {dateTotals.itemCount > 0 && (
            <View style={[styles.cartBadge, { backgroundColor: isDark ? '#FFFFFF' : '#000000', borderColor: theme.background }]}>
              <Text style={[styles.cartBadgeText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                {dateTotals.itemCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* 2. Universal Search Input */}
      <SearchInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        onClear={() => setSearchQuery('')}
        placeholder="Search dishes, ingredients (e.g. Curry, Salmon, Vegan)..."
      />

      {/* 3. Minimal Compressed Date Selector */}
      <DateSelector
        deliveryDates={deliveryDates}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      {/* 4. Cutoff Notice Banner */}
      <CutoffBanner selectedOption={selectedDateOption} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {/* 5. Menu Segment Toggle */}
        <MenuSegmentToggle
          activeMenuType={activeMenuType}
          onMenuTypeChange={setActiveMenuType}
        />

        {/* Search Results Summary when Query is Active */}
        {searchQuery.trim().length > 0 && (
          <View style={styles.searchSummaryRow}>
            <Text style={[styles.searchSummaryText, { color: theme.textSecondary }]}>
              Found <Text style={[styles.searchSummaryBold, { color: theme.textPrimary }]}>{totalMatchingDishesCount}</Text> matching {totalMatchingDishesCount === 1 ? 'dish' : 'dishes'} for "{searchQuery}"
            </Text>
          </View>
        )}

        {/* 6. Category & Dish List or Empty Search State */}
        {filteredCategoriesWithDishes.length === 0 ? (
          <View style={[styles.emptySearchContainer, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
            <Ionicons name="search" size={40} color={theme.textMuted} />
            <Text style={[styles.emptySearchTitle, { color: theme.textPrimary }]}>
              No dishes found for '{searchQuery}'
            </Text>
            <Text style={[styles.emptySearchSubtitle, { color: theme.textSecondary }]}>
              Try checking your spelling or exploring our categories above.
            </Text>
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              style={[styles.clearSearchBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
            >
              <Text style={[styles.clearSearchBtnText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
                Clear Search Filter
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          filteredCategoriesWithDishes.map((group) => (
            <CategorySection
              key={group.category.id}
              category={group.category}
              dishes={group.dishes}
              isOrderable={isOrderable}
              onAddToCart={handleOpenAddModal}
            />
          ))
        )}

        <View style={styles.footerSpacing} />
      </ScrollView>

      {/* Floating Cart Bar */}
      {dateTotals.itemCount > 0 && (
        <FloatingCartBar
          itemCount={dateTotals.itemCount}
          formattedTotal={dateTotals.formattedTotalZar}
          deliveryDateFormatted={selectedDateOption?.fullFormattedDate || selectedDate}
          onPress={onNavigateToCheckout || openCartModal}
        />
      )}

      {/* Allergy & Special Instructions Bottom Sheet Modal */}
      <AllergyModal
        visible={isAllergyModalVisible}
        dish={selectedDishForModal}
        selectedDateFormatted={selectedDateOption?.fullFormattedDate || selectedDate}
        onClose={() => setIsAllergyModalVisible(false)}
        onConfirm={handleConfirmAddToCart}
      />

      {/* Cart Summary Modal */}
      <CartModal
        visible={isCartModalOpen}
        items={dateItems}
        deliveryDateFormatted={selectedDateOption?.fullFormattedDate || selectedDate}
        totals={dateTotals}
        onClose={closeCartModal}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearCart={() => clearCartForDate(selectedDate)}
        onProceedToCheckout={() => {
          closeCartModal();
          if (onNavigateToCheckout) {
            onNavigateToCheckout();
          }
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  topBarLeftSpacer: {
    width: 38,
  },
  centerBrandWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerLogo: {
    width: 28,
    height: 28,
  },
  headerBrandText: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  cartIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
  },
  cartBadgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  scrollContainer: {
    paddingBottom: 110,
  },
  searchSummaryRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  searchSummaryText: {
    fontSize: 13,
  },
  searchSummaryBold: {
    fontWeight: '800',
  },
  emptySearchContainer: {
    marginHorizontal: 16,
    marginTop: 24,
    padding: 28,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptySearchTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySearchSubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  clearSearchBtn: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  clearSearchBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerSpacing: {
    height: 40,
  },
});
