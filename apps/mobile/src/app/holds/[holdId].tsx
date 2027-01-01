import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { Card, GhostButton, PrimaryButton, ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api, friendlyError } from '../../lib/api';
import { formatMoney } from '../../lib/media';
import { colors, fonts } from '../../theme/tokens';
import type { Hold } from '../../lib/types';

// Step 5 ends here: active reservation summary + release. Checkout is Step 6.
export default function HoldSummary() {
  const { holdId } = useLocalSearchParams<{ holdId: string }>();
  const { user } = useSession();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const fetchedAt = useRef(Date.now());
  const hold = useQuery({
    queryKey: ['hold', holdId, user?.id],
    queryFn: async () => {
      const h = await api<Hold>(`/holds/${holdId}`, { auth: true });
      fetchedAt.current = Date.now();
      return h;
    },
  });
  const data = hold.data;
  useEffect(() => {
    if (!data || data.state !== 'ACTIVE') { setRemaining(null); return; }
    const serverMs = new Date(data.server_time).getTime();
    const expiresMs = new Date(data.expires_at).getTime();
    const tick = () => {
      const elapsed = Date.now() - fetchedAt.current;
      setRemaining(Math.max(0, Math.floor((expiresMs - serverMs - elapsed) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [data]);
  useEffect(() => {
    if (remaining === 0 && data?.state === 'ACTIVE') hold.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  if (hold.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (hold.isError || !data) {
    return <StateView kind="error" title="Reservation not found"
      body="This reservation may have expired or belongs to another account."
      action="Back to Explore" onAction={() => router.replace('/(tabs)')} />;
  }
  if (data.state !== 'ACTIVE') {
    return <StateView kind="empty"
      title={data.state === 'EXPIRED' ? 'Time ran out' : `Reservation ${data.state.toLowerCase()}`}
      body={data.state === 'EXPIRED'
        ? 'Your seats were released. Check availability again to see what is still available.'
        : 'This reservation is no longer active.'}
      action="Explore events" onAction={() => router.replace('/(tabs)')} />;
  }
  const mm = String(Math.floor((remaining ?? 0) / 60)).padStart(2, '0');
  const ss = String((remaining ?? 0) % 60).padStart(2, '0');
  const release = () => {
    Alert.alert('Release seats?', 'Your reservation will be cancelled and seats returned.', [
      { text: 'Keep reservation', style: 'cancel' },
      {
        text: 'Release', style: 'destructive', onPress: async () => {
          setBusy(true);
          try {
            await api(`/holds/${holdId}/release`, { method: 'POST', auth: true });
            if (user) await AsyncStorage.removeItem(`ventora.hold.${user.id}`);
            router.replace('/(tabs)');
          } catch (e) { Alert.alert('Could not release', friendlyError(e)); hold.refetch(); }
          finally { setBusy(false); }
        },
      },
    ]);
  };
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <ScreenTitle title="Reservation held" sub={`Expires in ${mm}:${ss}. Complete checkout before the timer ends.`} />
      <Card>
        {data.items.map((i, idx) => (
          <View key={idx} style={s.row}>
            <Text style={s.item}>{i.label}{i.quantity > 1 ? ` × ${i.quantity}` : ''}</Text>
            <Text style={s.item}>{formatMoney(i.unit_price_minor * i.quantity, data.currency)}</Text>
          </View>
        ))}
        <View style={[s.row, s.totalRow]}>
          <Text style={s.total}>Total</Text>
          <Text style={s.total}>{formatMoney(data.quote.total_minor, data.currency)}</Text>
        </View>
        {data.quote.fee_minor > 0 ? <Text style={s.meta}>Includes fees {formatMoney(data.quote.fee_minor, data.currency)}</Text> : null}
        {data.quote.tax_minor > 0 ? <Text style={s.meta}>Includes tax {formatMoney(data.quote.tax_minor, data.currency)}</Text> : null}
      </Card>
      <PrimaryButton label="Continue to checkout" onPress={() => router.push(`/checkout/${holdId}`)} />
      <GhostButton label="Refresh status" onPress={() => hold.refetch()} />
      <GhostButton label={busy ? 'Releasing…' : 'Release seats'} onPress={busy ? undefined : release} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  item: { color: colors.text, fontFamily: fonts.body, flexShrink: 1 },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8, paddingTop: 14 },
  total: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 17 },
  meta: { color: colors.secondary, fontFamily: fonts.body },
});
