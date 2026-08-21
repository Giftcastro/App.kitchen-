import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useDeliveryCalendar } from '../hooks/useDeliveryCalendar';
import { DateSelector } from '../components/DateSelector';
import { CutoffBanner } from '../components/CutoffBanner';
import { MenuSegmentToggle } from '../components/MenuSegmentToggle';
import { CategorySection } from '../components/CategorySection';
import { AllergyModal } from '../components/AllergyModal';
import { FloatingCartBar } from '../components/FloatingCartBar';
import { CartModal } from '../components/CartModal';
import { MENU_CATEGORIES, MENU_ITEMS } from '../data/mockData';
import { MenuItem, MenuType } from '../types';
import { colors } from '../theme';

export const MenuBrowserScreen: React.FC = () => {
  const { currentUser, signOut } = useAuth();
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
  } = useCart();

  const {
    deliveryDates,
    selectedDate,
    setSelectedDate,
    selectedDateOption,
    isOrderable,
    currentTimeSAST,
  } = useDeliveryCalendar();

  const [activeMenuType, setActiveMenuType] = useState<MenuType>('standard');
  const [selectedDishForModal, setSelectedDishForModal] = useState<MenuItem | null>(null);
  const [isAllergyModalVisible, setIsAllergyModalVisible] = useState<boolean>(false);

  // Cart summary for the active selected delivery date
  const dateTotals = getActiveDateTotals(selectedDate);
  const dateItems = activeDateCartItems(selectedDate);

  // Filter categories matching active menu type
  const categories = useMemo(() => {
    return MENU_CATEGORIES.filter((cat) => cat.menuType === activeMenuType).sort(
      (a, b) => a.displayOrder - b.displayOrder
    );
  }, [activeMenuType]);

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

  const handleSignOutPress = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of Kitchen Co.?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => signOut(),
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />

      {/* 1. Top Bar */}
      <View style={styles.topBar}>
        {/* User Corporate Location Pill */}
        <View style={styles.locationPill}>
          <Ionicons name="location-sharp" size={14} color={colors.primary} />
          <Text style={styles.locationText} numberOfLines={1}>
            {currentUser?.locationName || 'Intellect Design • Sandhurst Building 1'}
          </Text>
        </View>

        {/* Right Actions: Clock pill + Cart Icon with badge + Profile / Logout */}
        <View style={styles.topBarActions}>
          <TouchableOpacity
            onPress={openCartModal}
            style={styles.cartIconBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="cart" size={22} color={colors.textPrimary} />
            {dateTotals.itemCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{dateTotals.itemCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSignOutPress}
            style={styles.profileBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="log-out-outline" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {/* 2. 14-Weekday Advance Date Selector (Horizontal Scroll) */}
        <DateSelector
          deliveryDates={deliveryDates}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />

        {/* 3. Cutoff Notice Banner (Sticky below calendar) */}
        <CutoffBanner selectedOption={selectedDateOption} />

        {/* 4. Menu Segment Toggle */}
        <MenuSegmentToggle
          activeMenuType={activeMenuType}
          onMenuTypeChange={setActiveMenuType}
        />

        {/* 5. Category & Dish List (Text-First Design) */}
        {categories.map((category) => {
          const categoryDishes = MENU_ITEMS.filter(
            (dish) =>
              dish.categoryId === category.id &&
              dish.menuType === activeMenuType &&
              dish.isAvailable
          );

          return (
            <CategorySection
              key={category.id}
              category={category}
              items={categoryDishes}
              onAddItem={handleOpenAddModal}
              disabled={!isOrderable}
            />
          );
        })}

        {/* Footer padding for floating cart bar */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* 6. Allergy / Notes Bottom Sheet Modal (Triggered on + Add) */}
      <AllergyModal
        visible={isAllergyModalVisible}
        item={selectedDishForModal}
        selectedDateOption={selectedDateOption}
        onClose={() => setIsAllergyModalVisible(false)}
        onConfirm={handleConfirmAddToCart}
      />

      {/* 7. Floating Bottom Cart Bar */}
      <FloatingCartBar
        itemCount={dateTotals.itemCount}
        formattedTotalZar={dateTotals.formattedTotalZar}
        onReviewPress={openCartModal}
        deliveryDateLabel={
          selectedDateOption
            ? `${selectedDateOption.dayName}, ${selectedDateOption.dayNumber} ${selectedDateOption.monthName}`
            : undefined
        }
      />

      {/* 8. Full Order Review & Scheduled Delivery Confirmation Modal */}
      <CartModal
        visible={isCartModalOpen}
        items={dateItems}
        selectedDateOption={selectedDateOption}
        userLocation={currentUser?.locationName}
        totalZarFormatted={dateTotals.formattedTotalZar}
        onClose={closeCartModal}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearDateCart={clearCartForDate}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  locationPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginRight: 10,
    gap: 6,
  },
  locationText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cartIconBtn: {
    position: 'relative',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: colors.primary,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  cartBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  scrollContainer: {
    paddingBottom: 90,
  },
  bottomSpacer: {
    height: 60,
  },
});
