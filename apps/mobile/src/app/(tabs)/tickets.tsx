import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api } from '../../lib/api';
import { ticketStatusLabel } from '../../lib/checkout';
import { formatWhen, resolveMedia } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { Ticket } from '../../lib/types';

export default function Tickets() {
  const { status, user } = useSession();
  const tickets = useQuery({ queryKey: ['tickets', user?.id], enabled: !!user,
    queryFn: () => api<Ticket[]>('/tickets', { auth: true }) });
  if (status === 'restoring' || tickets.isLoading)
    return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user) return <StateView kind="empty" title="Sign in to see tickets"
    body="Tickets you book appear here with a signed QR for entry." action="Sign in"
    onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: '/(tabs)/tickets' } })} />;
  if (tickets.isError) return <StateView kind="error" title="Could not load tickets"
    body="Check your connection and try again." action="Retry" onAction={() => tickets.refetch()} />;
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={tickets.data ?? []}
      keyExtractor={(t) => t.id}
      ListHeaderComponent={<ScreenTitle title="My tickets" sub="One pass per ticket. Tap for the entry QR." />}
      ListEmptyComponent={<Text style={s.meta}>No tickets yet. Book an event and your passes appear here.</Text>}
      renderItem={({ item: t }) => {
        const cover = resolveMedia(t.cover_url);
        return (
          <Pressable accessibilityRole="button" style={s.card} onPress={() => router.push(`/tickets/${t.id}`)}>
            {cover ? <Image source={{ uri: cover }} style={s.img} contentFit="cover" /> : null}
            <View style={s.body}>
              <Text style={s.title}>{t.event_title ?? 'Event'}</Text>
              <Text style={s.meta}>{t.label} · {t.venue_name ?? ''}</Text>
              {t.starts_at ? <Text style={s.meta}>{formatWhen(t.starts_at, t.timezone ?? 'UTC')}</Text> : null}
              <Text style={[s.status, t.state !== 'ISSUED' && !t.checkin_blocked ? s.dim : null]}>
                {ticketStatusLabel(t.state, t.checkin_blocked)}</Text>
            </View>
          </Pressable>
        );
      }} />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, overflow: 'hidden', marginTop: 12 },
  img: { width: '100%', aspectRatio: 16 / 7 }, body: { padding: 16, gap: 4 },
  title: { color: colors.text, fontFamily: fonts.headingMedium, fontSize: 19 },
  meta: { color: colors.secondary, fontFamily: fonts.body },
  status: { color: colors.success, fontFamily: fonts.bodyMedium, marginTop: 4 },
  dim: { color: colors.warning },
});
