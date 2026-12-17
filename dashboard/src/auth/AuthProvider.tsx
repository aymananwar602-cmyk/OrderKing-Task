import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet } from 'react-router';
import { supabase } from '../lib/supabase';

interface AuthState {
  loading: boolean;
  session: Session | null;
}

const AuthContext = createContext<AuthState>({ loading: true, session: null });

export const useAuth = () => use(AuthContext);

export const isAdmin = (session: Session | null) => session?.user.app_metadata.role === 'admin';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, session: null });
  const client = useQueryClient();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ loading: false, session });
      if (event === 'SIGNED_OUT') client.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export function RequireAdmin() {
  const { loading, session } = useAuth();
  if (loading) return null;
  return isAdmin(session) ? <Outlet /> : <Navigate to="/login" replace />;
}
