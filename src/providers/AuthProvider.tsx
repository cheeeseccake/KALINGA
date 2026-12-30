import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';
import { readJsonResponse } from '../lib/http.ts';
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
      const data = await readJsonResponse<{ user: KalingaUser }>(
        response,
        'Could not load your account profile.',
      );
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
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: string }).code)
          : '';
      console.error('Google Sign-In failed:', code || error);

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Sign-in is not authorized for ${host}. Open the app from the authorized preview URL or add this domain under Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Google sign-in is disabled for this Firebase project. Enable Google under Firebase Console → Authentication → Sign-in method.',
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          'Network error during Google sign-in. Check your connection and try again.',
        );
      } else if (code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') {
        setAuthError(
          'Authentication configuration could not be verified for this deployment.',
        );
      } else {
        setAuthError(
          code
            ? `Sign-in could not be completed (${code}). Please try again.`
            : 'Sign-in could not be completed. Please try again.',
        );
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
