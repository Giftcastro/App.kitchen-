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
import { AdminPortalScreen } from './src/screens/AdminPortalScreen';
import { BottomNavBar, TabScreen } from './src/components/BottomNavBar';

type ActiveView = 'menu' | 'checkout' | 'tracker' | 'history' | 'profile' | 'admin';

/**
 * @author jotshava@icloud.com
 * @constructor
 */

const MainNavigator: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { currentUser, isLoading } = useAuth();
  const { cartItems } = useCart();
  const [activeView, setActiveView] = useState<ActiveView>('menu');

  // Enforce menu view as initial active view upon user authentication
  useEffect(() => {
    if (currentUser) {
      setActiveView('menu');
    }
  }, [currentUser?.email]);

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

  // Screen 1: Domain-Gated Auth when unauthenticated
  if (!currentUser) {
    return <AuthScreen />;
  }

  // Active tab mapping for the 3-tab liquid glass bottom bar
  const currentBottomTab: TabScreen =
    activeView === 'admin'
      ? 'admin'
      : activeView === 'tracker'
      ? 'tracker'
      : activeView === 'profile' || activeView === 'history'
      ? 'profile'
      : 'menu';

  return (
    <View style={[styles.appContainer, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={styles.screenContainer}>
        {/* Screen 2: Menu Browser */}
        {activeView === 'menu' && (
          <MenuBrowserScreen
            onNavigateToCheckout={() => setActiveView('checkout')}
            onNavigateToProfile={() => setActiveView('profile')}
          />
        )}

        {/* Screen 3: Cart, Order Review & PayFast Checkout */}
        {activeView === 'checkout' && (
          <CheckoutScreen
            onNavigateToMenu={() => setActiveView('menu')}
            onNavigateToProfile={() => setActiveView('profile')}
            onNavigateToTracker={() => setActiveView('tracker')}
          />
        )}

        {/* Screen 6: Batch Order Status & Delivery Tracker */}
        {activeView === 'tracker' && (
          <DeliveryTrackerScreen
            onNavigateToMenu={() => setActiveView('menu')}
            onNavigateToHistory={() => setActiveView('history')}
          />
        )}

        {/* Screen 5: Past Orders, Invoices & Disputes */}
        {activeView === 'history' && (
          <OrderHistoryScreen
            onNavigateToMenu={() => setActiveView('menu')}
            onNavigateToTracker={() => setActiveView('tracker')}
          />
        )}

        {/* Screen 4: User Profile & Workplace Settings */}
        {activeView === 'profile' && (
          <ProfileScreen
            onNavigateToHistory={() => setActiveView('history')}
          />
        )}

        {/* Screen 7: Admin Portal & Kitchen Dispatch Dashboard (Admin / Chef only) */}
        {activeView === 'admin' && (
          <AdminPortalScreen
            onNavigateToMenu={() => setActiveView('menu')}
          />
        )}
      </View>

      {/* Sleek Liquid Glass Bottom Navigation Bar */}
      <BottomNavBar
        currentTab={currentBottomTab}
        onTabChange={(tab) => setActiveView(tab)}
        cartItemCount={totalCartCount}
      />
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
});
