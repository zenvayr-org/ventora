import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useQueryClient } from '@tanstack/react-query';
import { api, setSessionHooks } from '../lib/api';
import type { Session, User } from '../lib/types';

const REFRESH_KEY = 'ventora.refresh_token';
type Status = 'restoring' | 'guest' | 'signedIn';
type Ctx = {
  status: Status; user: User | null;
  signIn: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<{ auto_verified: boolean; message: string }>;
  signOut: () => Promise<{ serverRevoked: boolean }>;
  refreshProfile: () => Promise<void>;
};
const SessionCtx = createContext<Ctx | null>(null);
export function useSession() {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('restoring');
  const [user, setUser] = useState<User | null>(null);
  const accessRef = useRef<string | null>(null);
  const refreshPromise = useRef<Promise<boolean> | null>(null);
  const generation = useRef(0);
  const queryClient = useQueryClient();

  const applySession = useCallback(async (s: Session) => {
    if (!s.access_token || !s.refresh_token) throw new Error('Server did not return native tokens.');
    accessRef.current = s.access_token;
    await SecureStore.setItemAsync(REFRESH_KEY, s.refresh_token);
    setUser(s.user); setStatus('signedIn');
  }, []);

  const clearSession = useCallback(async () => {
    generation.current += 1;
    accessRef.current = null;
    await SecureStore.deleteItemAsync(REFRESH_KEY).catch(() => {});
    setUser(null); setStatus('guest');
    queryClient.clear();
  }, [queryClient]);

  const doRefresh = useCallback((): Promise<boolean> => {
    if (refreshPromise.current) return refreshPromise.current;
    const gen = generation.current;
    refreshPromise.current = (async () => {
      try {
        const token = await SecureStore.getItemAsync(REFRESH_KEY);
        if (!token) return false;
        const s = await api<Session>('/auth/refresh', { method: 'POST', body: { refresh_token: token } });
        if (gen !== generation.current) return false; // logged out / switched meanwhile
        await applySession(s);
        return true;
      } catch {
        if (gen === generation.current) await clearSession();
        return false;
      } finally { refreshPromise.current = null; }
    })();
    return refreshPromise.current;
  }, [applySession, clearSession]);

  useEffect(() => {
    setSessionHooks({ getAccessToken: () => accessRef.current, refresh: doRefresh });
  }, [doRefresh]);

  useEffect(() => {
    (async () => {
      const token = await SecureStore.getItemAsync(REFRESH_KEY).catch(() => null);
      if (!token) { setStatus('guest'); return; }
      const ok = await doRefresh();
      if (!ok) setStatus('guest');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<Ctx>(() => ({
    status, user,
    signIn: async (email, password) => {
      generation.current += 1;
      const s = await api<Session>('/auth/sign-in', {
        method: 'POST', body: { email: email.trim(), password, client: 'NATIVE' },
      });
      queryClient.clear();
      await applySession(s);
      return s.user;
    },
    register: async (name, email, password) =>
      api('/auth/register', { method: 'POST', body: { display_name: name.trim(), email: email.trim(), password } }),
    signOut: async () => {
      let serverRevoked = false;
      try {
        await api('/auth/sign-out', { method: 'POST', auth: true });
        serverRevoked = true;
      } catch { /* offline: device sign-out only, reported honestly */ }
      await clearSession();
      return { serverRevoked };
    },
    refreshProfile: async () => {
      const me = await api<User>('/users/me', { auth: true });
      setUser(me);
    },
  }), [status, user, applySession, clearSession, queryClient]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}
