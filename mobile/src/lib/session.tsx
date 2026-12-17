import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { request } from './api';
import { useIsOnline } from './network';
import { secureStorage } from './secure-storage';
import type { User } from './types';

const KEY = 'session';

interface Session {
  token: string;
  /** Unix time in seconds, from the JWT. */
  expiresAt: number;
  user: User;
}

interface SessionState {
  loading: boolean;
  session: Session | null;
  /** Why the person is back at the login screen, if it was not their own choice. */
  notice: string | null;
  signIn(email: string, password: string): Promise<void>;
  /** Returns false when the account needs email confirmation first. */
  register(name: string, email: string, password: string): Promise<boolean>;
  signOut(): Promise<void>;
  /** For when the server no longer accepts the token. */
  expire(): Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

type TokenResponse = { session: { access_token: string; expires_at: number } | null };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const online = useIsOnline();

  useEffect(() => {
    secureStorage
      .get(KEY)
      .then((saved) => setSession(saved ? (JSON.parse(saved) as Session) : null))
      .catch(() => setSession(null)) // unreadable after a device restore, so start clean
      .finally(() => setLoading(false));
  }, []);

  const end = useCallback(async (reason: string | null) => {
    await secureStorage.remove(KEY);
    setNotice(reason);
    setSession(null);
  }, []);

  const start = useCallback(async ({ session: tokens }: TokenResponse) => {
    if (!tokens) return false;
    const user = await request<User>('/auth/me', { token: tokens.access_token });
    const next = { token: tokens.access_token, expiresAt: tokens.expires_at, user };
    await secureStorage.set(KEY, JSON.stringify(next));
    setNotice(null);
    setSession(next);
    return true;
  }, []);

  const expire = useCallback(() => end('Your session has expired. Sign in again to go on.'), [end]);

  // Automatic sign-out when the JWT expires. Without a connection nobody could sign in again, so a
  // cleaner in a basement keeps scanning into the queue and is signed out once back online.
  const expiresAt = session?.expiresAt;
  useEffect(() => {
    if (!expiresAt || !online) return;
    const left = expiresAt * 1000 - Date.now();
    const timer = setTimeout(() => void expire(), Math.min(Math.max(left, 0), 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [expiresAt, online, expire]);

  const value = useMemo<SessionState>(
    () => ({
      loading,
      session,
      notice,
      async signIn(email, password) {
        await start(await request<TokenResponse>('/auth/login', { method: 'POST', body: { email, password } }));
      },
      async register(name, email, password) {
        return start(await request<TokenResponse>('/auth/register', { method: 'POST', body: { name, email, password } }));
      },
      signOut: () => end(null),
      expire,
    }),
    [loading, session, notice, start, end, expire],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionState {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider');
  return value;
}

/** For screens that only exist while signed in. */
export function useSignedIn(): Session {
  const { session } = useSession();
  if (!session) throw new Error('This screen needs a signed-in user');
  return session;
}
