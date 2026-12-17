import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, request } from './api';
import { useIsOnline } from './network';
import { toTodayRooms, type TodayRoom } from './rooms';
import { useSession } from './session';
import { useSync } from './sync';
import type { MyRoom } from './types';

interface Saved {
  items: MyRoom[];
  savedAt: number;
}

interface TodayState {
  rooms: TodayRoom[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  /** When the list came from the server. */
  savedAt: number | null;
  refresh(): Promise<void>;
}

/** New rooms and schedules show up within this time while the app is open. */
const REFRESH_MS = 30_000;

const TodayContext = createContext<TodayState | null>(null);

/** Today's rooms, shared by the list and the scan flow, and kept on the phone for offline use. */
export function TodayProvider({ children }: { children: ReactNode }) {
  const { session, expire } = useSession();
  const { queue, version } = useSync();
  const online = useIsOnline();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);

  const token = session?.token;
  const key = `rooms:${session?.user.id}`;

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const { items } = await request<{ items: MyRoom[] }>('/rooms/my', { token });
      const next = { items, savedAt: Date.now() };
      setSaved(next);
      setNow(next.savedAt);
      setError(null);
      await AsyncStorage.setItem(key, JSON.stringify(next));
    } catch (problem) {
      if (problem instanceof ApiError && problem.statusCode === 401) return expire();
      setError((problem as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, key, expire]);

  useEffect(() => {
    if (!token) return;
    let current = true;
    void AsyncStorage.getItem(key).then((text) => {
      if (!text || !current) return;
      setSaved((value) => value ?? (JSON.parse(text) as Saved));
      setLoading(false);
    });
    return () => {
      current = false;
    };
  }, [token, key]);

  // Load at the start, after each sync and when the connection returns.
  useEffect(() => void load(), [load, version, online]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now()); // due turns into overdue by itself
      if (online && AppState.currentState === 'active') void load();
    }, REFRESH_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [load, online]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const value = useMemo(
    () => ({
      rooms: toTodayRooms(saved?.items ?? [], queue, now),
      loading: loading && !saved,
      refreshing,
      error,
      savedAt: saved?.savedAt ?? null,
      refresh,
    }),
    [saved, queue, now, loading, refreshing, error, refresh],
  );
  return <TodayContext value={value}>{children}</TodayContext>;
}

export function useToday(): TodayState {
  const value = use(TodayContext);
  if (!value) throw new Error('useToday needs a TodayProvider');
  return value;
}
