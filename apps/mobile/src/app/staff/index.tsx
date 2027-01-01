import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api } from '../../lib/api';
import { formatWhen } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { StaffOccurrence } from '../../lib/types';

// Staff mode is server-authorized: only assigned occurrences are listed,
// and the check-in endpoint re-checks assignment on every scan.
export default function StaffHome() {
  const { status, user } = useSession();
  const staff = useQuery({ queryKey: ['staff-occurrences', user?.id], enabled: !!user,
    queryFn: () => api<StaffOccurrence[]>('/staff/occurrences', { auth: true }) });
  if (status === 'restoring' || staff.isLoading)
    return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user) return <StateView kind="empty" title="Staff sign-in required"
    body="Sign in with your staff account to scan tickets." action="Sign in"
    onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: '/staff' } })} />;
  if (staff.isError) return <StateView kind="error" title="Could not load staff events"
    body="Check your connection and try again." action="Retry" onAction={() => staff.refetch()} />;
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={staff.data ?? []}
      keyExtractor={(o) => o.occurrence_id}
      ListHeaderComponent={<ScreenTitle title="Staff mode" sub="Choose your assigned event to start scanning." />}
      ListEmptyComponent={<Text style={s.meta}>
        No staff assignments on this account. An organizer must assign you to an event before you can scan.</Text>}
      renderItem={({ item: o }) => (
        <Pressable accessibilityRole="button" style={s.card}
          onPress={() => router.push({ pathname: '/staff/scan', params: { occurrenceId: o.occurrence_id, title: o.event_title } })}>
          <Text style={s.title}>{o.event_title}</Text>
          <Text style={s.meta}>{formatWhen(o.starts_at, 'UTC')} · {o.role}</Text>
        </Pressable>
      )} />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, padding: 16, gap: 6, marginTop: 12, minHeight: 56 },
  title: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 17 },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21 },
});
