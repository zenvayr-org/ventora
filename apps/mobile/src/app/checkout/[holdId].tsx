import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, GhostButton, PrimaryButton, ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api, friendlyError } from '../../lib/api';
import { orderIdempotencyKey, parsePending, pendingKey, type PendingOrder } from '../../lib/checkout';
import { formatMoney } from '../../lib/media';
import { colors, fonts } from '../../theme/tokens';
import type { CheckoutResult, Hold, Order } from '../../lib/types';

export default function Checkout() {
  const { holdId } = useLocalSearchParams<{ holdId: string }>();
  const { status, user } = useSession();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const paying = useRef(false);

  const hold = useQuery({
    queryKey: ['hold', holdId, user?.id], enabled: !!user,
    queryFn: () => api<Hold>(`/holds/${holdId}`, { auth: true }),
  });

  // Restore a pending order for this hold after an app restart/interruption.
  useEffect(() => {
    if (!user) return;
    (async () => {
      const pending = parsePending(await AsyncStorage.getItem(pendingKey(user.id)));
      if (pending?.holdId === holdId && pending.orderId) {
        try {
          const o = await api<Order>(`/orders/${pending.orderId}`, { auth: true });
          if (o.status === 'PAID') { router.replace(`/orders/${o.id}`); return; }
          setOrder(o); setAttemptId(pending.attemptId ?? null);
        } catch { /* stale pending record; create flow below reuses hold */ }
      }
    })();
  }, [user, holdId]);

  if (status === 'restoring' || hold.isLoading)
    return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user)
    return <StateView kind="empty" title="Sign in to check out"
      body="Your reservation stays held while you sign in."
      action="Sign in" onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: `/checkout/${holdId}` } })} />;
  if (hold.isError || !hold.data)
    return <StateView kind="error" title="Reservation not found"
      body="This reservation may have expired." action="Explore events"
      onAction={() => router.replace('/(tabs)')} />;
  const data = hold.data;
  if (data.state !== 'ACTIVE' && data.state !== 'PAYMENT_PENDING' && !order)
    return <StateView kind="empty" title="Reservation no longer active"
      body="Your seats were released. Check availability again."
      action="Explore events" onAction={() => router.replace('/(tabs)')} />;

  const persist = async (p: PendingOrder) =>
    AsyncStorage.setItem(pendingKey(user.id), JSON.stringify(p));

  const ensureOrderAndAttempt = async (): Promise<{ order: Order; attemptId: string | null }> => {
    const key = orderIdempotencyKey(holdId);
    let o = order;
    if (!o) {
      o = await api<Order>('/orders', { method: 'POST', auth: true, idempotencyKey: key,
        body: { hold_id: holdId, contact_name: user.display_name, contact_email: user.email } });
      setOrder(o);
      await persist({ holdId, orderId: o.id, idempotencyKey: key });
    }
    if (o.status === 'PAID') return { order: o, attemptId: null };
    const result = await api<CheckoutResult>(`/orders/${o.id}/checkout`,
      { method: 'POST', auth: true, body: {} });
    setOrder(result.order);
    const aid = result.attempt?.id ?? null;
    setAttemptId(aid);
    await persist({ holdId, orderId: o.id, attemptId: aid ?? undefined, idempotencyKey: key });
    return { order: result.order, attemptId: aid };
  };

  const pay = async () => {
    if (paying.current) return; // double-tap guard
    paying.current = true; setBusy(true);
    try {
      const { order: o, attemptId: aid } = await ensureOrderAndAttempt();
      if (o.status === 'PAID') { await finish(o); return; }
      if (!aid) throw new Error('Payment could not be started. Try again.');
      const confirmed = await api<{ order: Order }>(`/payments/attempts/${aid}/confirm`,
        { method: 'POST', auth: true });
      if (confirmed.order.status !== 'PAID')
        throw new Error('Payment is still pending. Check your orders before paying again.');
      await finish(confirmed.order);
    } catch (e) {
      Alert.alert('Payment not completed', friendlyError(e));
    } finally { paying.current = false; setBusy(false); }
  };
  const finish = async (o: Order) => {
    await AsyncStorage.removeItem(pendingKey(user.id));
    await AsyncStorage.removeItem(`ventora.hold.${user.id}`);
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    router.replace({ pathname: '/orders/[orderId]', params: { orderId: o.id, confirmed: '1' } });
  };

  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <ScreenTitle title="Checkout" sub="Review your reservation, then pay to receive your tickets." />
      <Card>
        {data.items.map((i, idx) => (
          <View key={idx} style={s.row}>
            <Text style={s.item}>{i.label}{i.quantity > 1 ? ` × ${i.quantity}` : ''}</Text>
            <Text style={s.item}>{formatMoney(i.unit_price_minor * i.quantity, data.currency)}</Text>
          </View>
        ))}
        <View style={[s.row, s.totalRow]}>
          <Text style={s.total}>Total due</Text>
          <Text style={s.total}>{formatMoney(data.quote.total_minor, data.currency)}</Text>
        </View>
        {order ? <Text style={s.meta}>Order {order.booking_reference} · {order.status.replace('_', ' ')}</Text> : null}
      </Card>
      <Text style={s.meta}>Payment is completed securely in the app. VENTORA never sees or stores card numbers here.</Text>
      <PrimaryButton label={busy ? 'Processing…' : `Pay ${formatMoney(data.quote.total_minor, data.currency)}`}
        onPress={busy ? undefined : pay} />
      <GhostButton label="Back to reservation" onPress={() => router.back()} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  item: { color: colors.text, fontFamily: fonts.body, flexShrink: 1 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 14 },
  total: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 17 },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21 },
});
