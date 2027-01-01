import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, GhostButton, PrimaryButton, ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api, friendlyError } from '../../lib/api';
import { formatMoney } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { Order } from '../../lib/types';

export default function OrderDetail() {
  const { orderId, confirmed } = useLocalSearchParams<{ orderId: string; confirmed?: string }>();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const order = useQuery({ queryKey: ['order', orderId, user?.id], enabled: !!user,
    queryFn: () => api<Order>(`/orders/${orderId}`, { auth: true }) });
  if (order.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user || order.isError || !order.data)
    return <StateView kind="error" title="Order not found"
      body="This order may belong to another account." action="My orders"
      onAction={() => router.replace('/orders')} />;
  const o = order.data;
  const requestRefund = () => {
    Alert.alert('Request a refund?', 'The organizer reviews refund requests. Tickets stay valid until a refund is approved.', [
      { text: 'Keep tickets', style: 'cancel' },
      { text: 'Request refund', onPress: async () => {
        setBusy(true);
        try {
          await api(`/orders/${o.id}/refund-requests`, { method: 'POST', auth: true,
            body: { reason: reason.trim() || null } });
          Alert.alert('Refund requested', 'We recorded your request. Watch Notifications for updates.');
          queryClient.invalidateQueries({ queryKey: ['orders'] });
        } catch (e) { Alert.alert('Could not request refund', friendlyError(e)); }
        finally { setBusy(false); }
      } },
    ]);
  };
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <ScreenTitle title={confirmed ? 'Booking confirmed' : o.booking_reference}
        sub={confirmed ? `Reference ${o.booking_reference}. Your tickets are in the Tickets tab.`
          : `Status: ${o.status.replace('_', ' ')}`} />
      <Card>
        {o.items.map((i, idx) => (
          <View key={idx} style={s.row}>
            <Text style={s.item}>{i.label}{i.quantity > 1 ? ` × ${i.quantity}` : ''}</Text>
            <Text style={s.item}>{formatMoney(i.unit_price_minor * i.quantity, o.currency)}</Text>
          </View>
        ))}
        <View style={[s.row, s.totalRow]}><Text style={s.total}>Total</Text>
          <Text style={s.total}>{formatMoney(o.quote.total_minor, o.currency)}</Text></View>
        {o.paid_at ? <Text style={s.meta}>Paid {new Date(o.paid_at).toLocaleString()}</Text> : null}
      </Card>
      {o.status === 'PAID' ? <>
        <PrimaryButton label="View my tickets" onPress={() => router.replace('/(tabs)/tickets')} />
        <Text style={s.label}>Refund reason (optional)</Text>
        <TextInput value={reason} onChangeText={setReason} placeholder="Tell the organizer why"
          placeholderTextColor={colors.secondary} style={s.input} multiline />
        <GhostButton label={busy ? 'Sending…' : 'Request refund'} onPress={busy ? undefined : requestRefund} />
      </> : o.status === 'PAYMENT_PENDING' || o.status === 'PENDING' ? <>
        <Text style={s.meta}>Payment is not complete yet. Resume checkout from your reservation, or check again shortly. Do not pay twice for the same order.</Text>
        <PrimaryButton label="Check status" onPress={() => order.refetch()} />
      </> : null}
      <GhostButton label="All orders" onPress={() => router.replace('/orders')} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  item: { color: colors.text, fontFamily: fonts.body, flexShrink: 1 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 14 },
  total: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 17 },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21 },
  label: { color: colors.text, fontFamily: fonts.bodyMedium },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.button, color: colors.text, minHeight: 52, padding: 14, fontFamily: fonts.body },
});
