import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  RobotoCondensed_400Regular,
  RobotoCondensed_500Medium,
  RobotoCondensed_700Bold,
} from '@expo-google-fonts/roboto-condensed';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider, useCart } from './src/context/CartContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { MenuBrowserScreen } from './src/screens/MenuBrowserScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { OrderHistoryScreen } from './src/screens/OrderHistoryScreen';
import { DeliveryTrackerScreen } from './src/screens/DeliveryTrackerScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { AdminPortalScreen } from './src/screens/AdminPortalScreen';
import { BottomNavBar, TabScreen } from './src/components/BottomNavBar';
import { Text, TouchableOpacity } from 'react-native';

type ActiveView = 'home' | 'checkout' | 'orders' | 'profile' | 'admin';

/**
 * @author jotshava@icloud.com
 * @constructor
 */

const MainNavigator: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { currentUser, isLoading } = useAuth();
  const { cartItems } = useCart();
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [isAdminPreview, setIsAdminPreview] = useState<boolean>(false);

  // Set initial view according to role
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'admin' || currentUser.role === 'chef') {
        setActiveView('admin');
      } else {
        setActiveView('home');
      }
    }
  }, [currentUser?.email, currentUser?.role]);

  const [fontsLoaded] = useFonts({
    GotchaGothic: require('./assets/fonts/Gotcha Gothic Regular.ttf'),
    'GotchaGothic-Light': require('./assets/fonts/Gotcha Gothic Light.ttf'),
    'GotchaGothic-StampBasic': require('./assets/fonts/Gotcha Gothic Stamp Basic.ttf'),
    RobotoCondensed_400Regular,
    RobotoCondensed_500Medium,
    RobotoCondensed_700Bold,
  });

  const totalCartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  if (isLoading || !fontsLoaded) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // Screen 1: Auth when unauthenticated
  if (!currentUser) {
    return <AuthScreen />;
  }

  // Active tab mapping for customer 3-tab liquid glass bottom bar
  const currentBottomTab: TabScreen =
    activeView === 'orders'
      ? 'orders'
      : activeView === 'profile'
      ? 'profile'
      : 'home';

  return (
    <View style={[styles.appContainer, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Floating Admin Preview Banner when an admin previews customer app */}
      {isAdminPreview && activeView !== 'admin' && (
        <View style={[styles.adminPreviewBanner, { backgroundColor: theme.chipBg, borderColor: theme.primary }]}>
          <Text style={[styles.adminPreviewText, { color: theme.textPrimary }]}>
            👤 <Text style={{ fontWeight: '700' }}>Admin Preview</Text> (Viewing as Customer)
          </Text>
          <TouchableOpacity
            onPress={() => {
              setIsAdminPreview(false);
              setActiveView('admin');
            }}
            activeOpacity={0.8}
            style={[styles.adminPreviewBtn, { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.adminPreviewBtnText, { color: theme.textInverse }]}>Back to Admin</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.screenContainer}>
        {/* Screen 2: Menu Browser (Home) */}
        {activeView === 'home' && (
          <MenuBrowserScreen
            onNavigateToCheckout={() => setActiveView('checkout')}
            onNavigateToProfile={() => setActiveView('profile')}
          />
        )}

        {/* Screen 3: Cart, Order Review & PayFast Checkout */}
        {activeView === 'checkout' && (
          <CheckoutScreen
            onNavigateToMenu={() => setActiveView('home')}
            onNavigateToProfile={() => setActiveView('profile')}
            onNavigateToTracker={() => setActiveView('orders')}
          />
        )}

        {/* Screen 4: Unified Orders (Active Orders & Order History) */}
        {activeView === 'orders' && (
          <OrdersScreen
            onNavigateToMenu={() => setActiveView('home')}
          />
        )}

        {/* Screen 5: User Profile & Workplace Settings */}
        {activeView === 'profile' && (
          <ProfileScreen
            onNavigateToOrders={() => setActiveView('orders')}
            onNavigateToAdmin={() => setActiveView('admin')}
          />
        )}

        {/* Screen 6: Central Command Admin Portal (Top Navigation Strip) */}
        {activeView === 'admin' && (
          <AdminPortalScreen
            onEnterCustomerView={() => {
              setIsAdminPreview(true);
              setActiveView('home');
            }}
          />
        )}
      </View>

      {/* Liquid Glass Bottom Navigation Bar (Hidden in Admin Mode) */}
      {activeView !== 'admin' && (
        <BottomNavBar
          currentTab={currentBottomTab}
          onTabChange={(tab) => setActiveView(tab)}
          cartItemCount={totalCartCount}
        />
      )}
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <CartProvider>
            <MainNavigator />
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
  },
  screenContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminPreviewBanner: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  adminPreviewText: {
    fontSize: 12,
  },
  adminPreviewBtn: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  adminPreviewBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
