import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, GhostButton, ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api } from '../../lib/api';
import { registerForPush } from '../../lib/push';
import { colors, fonts, radius } from '../../theme/tokens';
import type { AppNotification, NotificationPrefs } from '../../lib/types';

const PREFS: { key: keyof NotificationPrefs; label: string }[] = [
  { key: 'booking_updates', label: 'Booking updates' },
  { key: 'event_reminders', label: 'Event reminders' },
  { key: 'saved_event_alerts', label: 'Saved event alerts' },
  { key: 'organizer_news', label: 'Organizer news' },
];

export default function NotificationsInbox() {
  const { status, user } = useSession();
  const queryClient = useQueryClient();
  const [pushMsg, setPushMsg] = useState('');
  const inbox = useQuery({ queryKey: ['notifications', user?.id], enabled: !!user,
    queryFn: () => api<AppNotification[]>('/notifications', { auth: true }) });
  const prefs = useQuery({ queryKey: ['notification-prefs', user?.id], enabled: !!user,
    queryFn: () => api<NotificationPrefs>('/notifications/preferences', { auth: true }) });
  const markRead = useMutation({
    mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST', auth: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const savePrefs = useMutation({
    mutationFn: (next: NotificationPrefs) =>
      api<NotificationPrefs>('/notifications/preferences', { method: 'PUT', auth: true, body: next }),
    onSuccess: (data) => queryClient.setQueryData(['notification-prefs', user?.id], data),
  });

  if (status === 'restoring' || inbox.isLoading)
    return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user) return <StateView kind="empty" title="Sign in for notifications"
    body="Booking updates and reminders appear here." action="Sign in"
    onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: '/notifications' } })} />;
  if (inbox.isError) return <StateView kind="error" title="Could not load notifications"
    body="Check your connection and try again." action="Retry" onAction={() => inbox.refetch()} />;

  const open = (n: AppNotification) => {
    if (!n.read) markRead.mutate(n.id);
    // Deep link only to in-app destinations after auth (already signed in).
    if (/ticket|booking|order|refund|check/i.test(`${n.kind} ${n.title}`))
      router.push('/(tabs)/tickets');
  };
  const enablePush = async () => {
    const result = await registerForPush();
    setPushMsg(result.state === 'registered'
      ? 'Push permission granted on this device. Delivery activates with the installed build and server sender.'
      : result.state === 'denied'
        ? 'Notification permission was denied. You can enable it in phone settings.'
        : result.reason);
  };

  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={inbox.data ?? []}
      keyExtractor={(n) => n.id}
      ListHeaderComponent={(
        <View style={{ gap: 14 }}>
          <ScreenTitle title="Notifications" sub="Updates about your bookings and saved events." />
          <Card>
            <Text style={s.cardTitle}>Preferences</Text>
            {PREFS.map(({ key, label }) => (
              <View key={key} style={s.prefRow}>
                <Text style={s.meta}>{label}</Text>
                <Switch value={!!prefs.data?.[key]} disabled={!prefs.data || savePrefs.isPending}
                  trackColor={{ true: colors.primary }}
                  onValueChange={(v) => prefs.data && savePrefs.mutate({ ...prefs.data, [key]: v })} />
              </View>
            ))}
            <GhostButton label="Enable push on this phone" onPress={enablePush} />
            {pushMsg ? <Text style={s.meta}>{pushMsg}</Text> : null}
          </Card>
        </View>
      )}
      ListEmptyComponent={<Text style={s.meta}>Nothing yet. Booking confirmations and reminders will appear here.</Text>}
      renderItem={({ item: n }) => (
        <Pressable accessibilityRole="button" style={[s.card, !n.read && s.unread]} onPress={() => open(n)}>
          <Text style={s.title}>{n.title}</Text>
          {n.body ? <Text style={s.meta}>{n.body}</Text> : null}
          {n.created_at ? <Text style={s.time}>{new Date(n.created_at).toLocaleString()}</Text> : null}
        </Pressable>
      )} />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, padding: 16, gap: 6, marginTop: 12 },
  unread: { borderColor: colors.primary },
  cardTitle: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16, marginBottom: 8 },
  prefRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 },
  title: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21 },
  time: { color: colors.secondary, fontFamily: fonts.body, fontSize: 12 },
});
