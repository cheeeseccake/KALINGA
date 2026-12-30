import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type { KalingaUser } from '../types/kalinga.ts';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  kalingaUser: KalingaUser | null;
  loading: boolean;
  signingIn: boolean;
  authError: string | null;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasRole: (...roleSlugs: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [kalingaUser, setKalingaUser] = useState<KalingaUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const hydrateFromBackend = useCallback(async () => {
    try {
      const response = await authFetch('/api/v1/user');
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Could not load your account profile.');
      }
      const data = await response.json();
      setKalingaUser(data.user);
      setAuthError(null);
    } catch (error) {
      console.error('Failed to hydrate KALINGA user:', error);
      setKalingaUser(null);
      setAuthError(error instanceof Error ? error.message : 'Unable to sync account.');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await hydrateFromBackend();
      } else {
        setKalingaUser(null);
        setAuthError(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [hydrateFromBackend]);

  const signIn = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      return true;
    } catch (error: unknown) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: string }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else {
        setAuthError('Sign-in could not be completed. Please try again.');
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await logOut();
    setKalingaUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await hydrateFromBackend();
  }, [hydrateFromBackend]);

  const hasRole = useCallback(
    (...roleSlugs: string[]) => {
      if (!kalingaUser) return false;
      return kalingaUser.roles.some((r) => roleSlugs.includes(r.slug));
    },
    [kalingaUser],
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        kalingaUser,
        loading,
        signingIn,
        authError,
        signIn,
        signOut,
        refreshUser,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
