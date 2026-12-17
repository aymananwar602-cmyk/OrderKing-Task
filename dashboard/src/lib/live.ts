import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from './supabase';

/** Refreshes the dashboard the moment a scan is stored. Returns whether the connection is up. */
export function useLiveScans(): boolean {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ['scans'] });
      void client.invalidateQueries({ queryKey: ['summary'] });
      void client.invalidateQueries({ queryKey: ['chain'] });
    };
    // Row level security applies here too: only an admin session receives these events.
    const channel = supabase
      .channel('live-scans')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'scans' }, () => {
        toast.success('New cleaning confirmed');
        refresh();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'scans' }, refresh)
      .subscribe((status) => setConnected(status === 'SUBSCRIBED'));
    return () => void supabase.removeChannel(channel);
  }, [client]);

  return connected;
}
