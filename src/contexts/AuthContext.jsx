// src/contexts/AuthContext.jsx
//
// Single shared auth subscription for the entire app.
// Before this, every component that called useAuth() created its own
// independent onAuthStateChanged + onSnapshot listener. Navigating to a
// new route mounted a fresh ProtectedRoute, which spun up a new Firestore
// listener from scratch — creating a race window where MFA token refresh
// errors would (briefly) leave role=null and trigger a redirect to /admin/my.
//
// Now there is exactly ONE subscription. The auth state is settled once on
// app load and shared across every component via context. Navigation never
// re-subscribes to Firestore.

import React, { createContext, useContext } from 'react';
import { useAuthInternal } from '../hooks/useAuth';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const auth = useAuthInternal();
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};
