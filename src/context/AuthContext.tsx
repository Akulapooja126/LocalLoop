import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, extractErrorMessage, setAuthToken } from '../services/api';
import type { Seller, User } from '../types';

interface AuthContextValue {
  user: User | null;
  seller: Seller | null;
  unreadNotifications: number;
  loading: boolean;
  refreshMe: () => Promise<void>;
  setSession: (token: string, user: User, seller?: Seller | null) => void;
  logout: () => Promise<void>;
  setUnreadNotifications: (count: number) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  seller: null,
  unreadNotifications: 0,
  loading: true,
  refreshMe: async () => {},
  setSession: () => {},
  logout: async () => {},
  setUnreadNotifications: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [seller, setSeller] = useState<Seller | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      if (data.success && data.user) {
        setUser(data.user);
        setSeller(data.seller || null);
        setUnreadNotifications(data.unreadNotifications || 0);
      } else {
        setUser(null);
        setSeller(null);
        setUnreadNotifications(0);
      }
    } catch {
      setUser(null);
      setSeller(null);
      setUnreadNotifications(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const setSession = useCallback((token: string, nextUser: User, nextSeller?: Seller | null) => {
    setAuthToken(token);
    setUser(nextUser);
    setSeller(nextSeller ?? null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.warn(extractErrorMessage(err));
    } finally {
      setAuthToken(null);
      setUser(null);
      setSeller(null);
      setUnreadNotifications(0);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        seller,
        unreadNotifications,
        loading,
        refreshMe,
        setSession,
        logout,
        setUnreadNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
