import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { Category, EventItem, Venue } from '../lib/types';
import { useSession } from './session';

export type EventFilters = { q?: string; category?: string; city?: string; sort?: string };
export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories'), staleTime: 5 * 60_000 });
}
export function useEvents(filters: EventFilters) {
  return useInfiniteQuery({
    queryKey: ['events', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const p = new URLSearchParams({ limit: '10', sort: filters.sort ?? 'starts_at' });
      if (filters.q) p.set('q', filters.q);
      if (filters.category) p.set('category', filters.category);
      if (filters.city) p.set('city', filters.city);
      if (pageParam) p.set('cursor', pageParam);
      return api<{ items: EventItem[]; next_cursor: string | null }>(`/events?${p}`, { signal });
    },
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
}
export function useEvent(slug: string) {
  return useQuery({ queryKey: ['event', slug], queryFn: () => api<EventItem>(`/events/${slug}`) });
}
export function useVenues() {
  return useQuery({ queryKey: ['venues'], queryFn: () => api<Venue[]>('/venues'), staleTime: 5 * 60_000 });
}
export function useVenue(slug: string) {
  return useQuery({ queryKey: ['venue', slug], queryFn: () => api<Venue>(`/venues/${slug}`) });
}
export function useOrganizer(slug: string) {
  return useQuery({
    queryKey: ['organizer', slug],
    queryFn: () => api<{ id: string; slug: string; name: string; events: EventItem[] }>(`/organizations/${slug}/profile`),
  });
}
export function useFavorites() {
  const { status, user } = useSession();
  return useQuery({
    queryKey: ['favorites', user?.id],
    enabled: status === 'signedIn',
    queryFn: () => api<EventItem[]>('/favorites', { auth: true }),
  });
}
export function useToggleFavorite() {
  const { user } = useSession();
  const qc = useQueryClient();
  const key = ['favorites', user?.id];
  return useMutation({
    mutationFn: async ({ event, saved }: { event: EventItem; saved: boolean }) => {
      if (saved) await api(`/favorites/${event.id}`, { method: 'DELETE', auth: true });
      else await api(`/favorites/${event.id}`, { method: 'PUT', auth: true });
    },
    onMutate: async ({ event, saved }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<EventItem[]>(key);
      qc.setQueryData<EventItem[]>(key, (old = []) =>
        saved ? old.filter((e) => e.id !== event.id) : [event, ...old]);
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
