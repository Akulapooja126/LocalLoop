import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from '../components/Toast';
import type { Cart } from '../types';

const EMPTY_CART: Cart = { items: [], itemCount: 0, subtotal: 0, deliveryFee: 0, total: 0 };

interface CartContextValue {
  cart: Cart;
  wishlistIds: string[];
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  refreshCart: () => Promise<void>;
  refreshWishlist: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => Promise<boolean>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  clearLocalCartState: () => void;
}

const CartContext = createContext<CartContextValue>({
  cart: EMPTY_CART,
  wishlistIds: [],
  drawerOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  refreshCart: async () => {},
  refreshWishlist: async () => {},
  addToCart: async () => false,
  updateQuantity: async () => {},
  removeItem: async () => {},
  toggleWishlist: async () => {},
  clearLocalCartState: () => {},
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [cart, setCart] = useState<Cart>(EMPTY_CART);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(EMPTY_CART);
      return;
    }
    try {
      const { data } = await api.get('/cart');
      if (data.success && data.cart) setCart(data.cart);
    } catch {
      // ignore if session invalidated
    }
  }, [user]);

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setWishlistIds([]);
      return;
    }
    try {
      const { data } = await api.get('/wishlist');
      if (data.success) setWishlistIds(data.productIds || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    void refreshCart();
    void refreshWishlist();
  }, [refreshCart, refreshWishlist]);

  const addToCart = useCallback(
    async (productId: string, quantity = 1): Promise<boolean> => {
      if (!user) {
        notify('Please sign in to add items to your cart.', 'info');
        return false;
      }
      try {
        const { data } = await api.post('/cart', { productId, quantity });
        if (data.success && data.cart) {
          setCart(data.cart);
          notify('Added to cart.', 'success');
          setDrawerOpen(true);
          return true;
        }
        return false;
      } catch (err) {
        notify(extractErrorMessage(err, 'Could not add item to cart.'), 'error');
        return false;
      }
    },
    [user, notify]
  );

  const updateQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      try {
        const { data } = await api.put(`/cart/${itemId}`, { quantity });
        if (data.success && data.cart) setCart(data.cart);
      } catch (err) {
        notify(extractErrorMessage(err, 'Could not update quantity.'), 'error');
      }
    },
    [notify]
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      try {
        const { data } = await api.delete(`/cart/${itemId}`);
        if (data.success && data.cart) {
          setCart(data.cart);
          notify('Item removed from cart.', 'info');
        }
      } catch (err) {
        notify(extractErrorMessage(err, 'Could not remove item.'), 'error');
      }
    },
    [notify]
  );

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        notify('Please sign in to save items to your wishlist.', 'info');
        return;
      }
      const saved = wishlistIds.includes(productId);
      try {
        if (saved) {
          await api.delete(`/wishlist/${productId}`);
          setWishlistIds((prev) => prev.filter((id) => id !== productId));
          notify('Removed from wishlist.', 'info');
        } else {
          await api.post('/wishlist', { productId });
          setWishlistIds((prev) => [...prev, productId]);
          notify('Saved to wishlist.', 'success');
        }
      } catch (err) {
        notify(extractErrorMessage(err, 'Wishlist update failed.'), 'error');
      }
    },
    [user, wishlistIds, notify]
  );

  return (
    <CartContext.Provider
      value={{
        cart,
        wishlistIds,
        drawerOpen,
        openDrawer: () => setDrawerOpen(true),
        closeDrawer: () => setDrawerOpen(false),
        refreshCart,
        refreshWishlist,
        addToCart,
        updateQuantity,
        removeItem,
        toggleWishlist,
        clearLocalCartState: () => setCart(EMPTY_CART),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
