import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { ChainCheck, OverdueItem, Page, Room, Scan, Staff, Summary } from '../types';
import { api, type Query } from './api';

/** Live updates arrive through Realtime. This keeps the page right when that connection is down. */
const FALLBACK_POLL_MS = 30_000;

export const useSummary = () =>
  useQuery({
    queryKey: ['summary'],
    queryFn: () => api.get<Summary>('/reports/summary'),
    refetchInterval: FALLBACK_POLL_MS,
  });

export const useScans = (query: Query) =>
  useQuery({
    queryKey: ['scans', query],
    queryFn: () => api.get<Page<Scan>>('/scans', query),
    placeholderData: keepPreviousData,
    refetchInterval: FALLBACK_POLL_MS,
  });

export const useOverdue = (query: Query) =>
  useQuery({
    queryKey: ['overdue', query],
    queryFn: async () => (await api.get<{ items: OverdueItem[] }>('/reports/overdue', query)).items,
    placeholderData: keepPreviousData,
  });

export const useRooms = () =>
  useQuery({ queryKey: ['rooms'], queryFn: async () => (await api.get<{ items: Room[] }>('/rooms')).items });

export const useStaff = () =>
  useQuery({ queryKey: ['staff'], queryFn: async () => (await api.get<{ items: Staff[] }>('/staff')).items });

export const useChainCheck = () =>
  useQuery({ queryKey: ['chain'], queryFn: () => api.get<ChainCheck>('/audit/verify') });

/** A change to rooms or schedules, with a toast for either outcome. */
export function useRoomChange<Input, Output>(run: (input: Input) => Promise<Output>, success: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      toast.success(success);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['rooms'] }),
        client.invalidateQueries({ queryKey: ['summary'] }),
        client.invalidateQueries({ queryKey: ['overdue'] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });
}
