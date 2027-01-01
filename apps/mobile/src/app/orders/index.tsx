import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api } from '../../lib/api';
import { formatMoney } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { Order } from '../../lib/types';

export default function Orders() {
  const { status, user } = useSession();
  const orders = useQuery({ queryKey: ['orders', user?.id], enabled: !!user,
    queryFn: () => api<Order[]>('/orders', { auth: true }) });
  if (status === 'restoring' || orders.isLoading)
    return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user) return <StateView kind="empty" title="Sign in to see orders"
    body="Your bookings and payment history live here." action="Sign in"
    onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: '/orders' } })} />;
  if (orders.isError) return <StateView kind="error" title="Could not load orders"
    body="Check your connection and try again." action="Retry" onAction={() => orders.refetch()} />;
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={orders.data ?? []}
      keyExtractor={(o) => o.id}
      ListHeaderComponent={<ScreenTitle title="Orders" sub="Every booking on your account." />}
      ListEmptyComponent={<Text style={s.meta}>No orders yet. Book an event to see it here.</Text>}
      renderItem={({ item: o }) => (
        <Pressable accessibilityRole="button" style={s.card}
          onPress={() => router.push(`/orders/${o.id}`)}>
          <View style={s.row}><Text style={s.ref}>{o.booking_reference}</Text>
            <Text style={s.status}>{o.status.replace('_', ' ')}</Text></View>
          <Text style={s.meta}>{o.items.map((i) => i.label).join(', ')}</Text>
          <Text style={s.total}>{formatMoney(o.quote.total_minor, o.currency)}</Text>
        </Pressable>
      )} />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, padding: 16, gap: 6, marginTop: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  ref: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  status: { color: colors.accent, fontFamily: fonts.bodyMedium },
  meta: { color: colors.secondary, fontFamily: fonts.body },
  total: { color: colors.text, fontFamily: fonts.bodySemi },
});
