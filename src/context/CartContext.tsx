import React, { createContext, useContext, useState, useMemo } from 'react';
import { CartItem, MenuItem } from '../types';

interface CartContextType {
  cartItems: CartItem[];
  activeDateCartItems: (deliveryDate: string) => CartItem[];
  addItem: (menuItem: MenuItem, quantity: number, allergyNotes?: string, deliveryDate?: string) => void;
  updateQuantity: (itemId: string, newQuantity: number) => void;
  removeItem: (itemId: string) => void;
  clearCartForDate: (deliveryDate: string) => void;
  clearAllCart: () => void;
  isCartModalOpen: boolean;
  openCartModal: () => void;
  closeCartModal: () => void;
  getActiveDateTotals: (deliveryDate: string) => {
    itemCount: number;
    totalZar: number;
    formattedTotalZar: string;
  };
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartModalOpen, setIsCartModalOpen] = useState<boolean>(false);

  const activeDateCartItems = (deliveryDate: string): CartItem[] => {
    return cartItems.filter((item) => item.targetDeliveryDate === deliveryDate);
  };

  const addItem = (
    menuItem: MenuItem,
    quantity: number,
    allergyNotes?: string,
    deliveryDate?: string
  ) => {
    if (quantity <= 0 || !deliveryDate) return;

    setCartItems((prevItems) => {
      // Find if identical item with same delivery date and same notes already exists
      const existingIndex = prevItems.findIndex(
        (item) =>
          item.menuItem.id === menuItem.id &&
          item.targetDeliveryDate === deliveryDate &&
          (item.allergyNotes || '').trim() === (allergyNotes || '').trim()
      );

      if (existingIndex > -1) {
        const updated = [...prevItems];
        const existing = updated[existingIndex];
        const newQty = existing.quantity + quantity;
        updated[existingIndex] = {
          ...existing,
          quantity: newQty,
          totalPrice: newQty * existing.unitPrice,
        };
        return updated;
      }

      const newItem: CartItem = {
        id: `cart_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        menuItem,
        quantity,
        allergyNotes: allergyNotes?.trim() || undefined,
        targetDeliveryDate: deliveryDate,
        unitPrice: menuItem.price,
        totalPrice: quantity * menuItem.price,
      };

      return [...prevItems, newItem];
    });
  };

  const updateQuantity = (itemId: string, newQuantity: number) => {
    setCartItems((prev) => {
      if (newQuantity <= 0) {
        return prev.filter((item) => item.id !== itemId);
      }
      return prev.map((item) => {
        if (item.id === itemId) {
          return {
            ...item,
            quantity: newQuantity,
            totalPrice: newQuantity * item.unitPrice,
          };
        }
        return item;
      });
    });
  };

  const removeItem = (itemId: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const clearCartForDate = (deliveryDate: string) => {
    setCartItems((prev) => prev.filter((item) => item.targetDeliveryDate !== deliveryDate));
  };

  const clearAllCart = () => {
    setCartItems([]);
  };

  const openCartModal = () => setIsCartModalOpen(true);
  const closeCartModal = () => setIsCartModalOpen(false);

  const getActiveDateTotals = (deliveryDate: string) => {
    const items = activeDateCartItems(deliveryDate);
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const totalZar = items.reduce((sum, item) => sum + item.totalPrice, 0);
    const formattedTotalZar = `R ${totalZar.toFixed(2)}`;

    return {
      itemCount,
      totalZar,
      formattedTotalZar,
    };
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        activeDateCartItems,
        addItem,
        updateQuantity,
        removeItem,
        clearCartForDate,
        clearAllCart,
        isCartModalOpen,
        openCartModal,
        closeCartModal,
        getActiveDateTotals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
