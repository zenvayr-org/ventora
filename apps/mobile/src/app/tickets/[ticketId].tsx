import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Card, GhostButton, PrimaryButton, ScreenTitle, StateView } from '../../components/ui';
import { useSession } from '../../features/session';
import { api, apiBinary, friendlyError } from '../../lib/api';
import { ticketStatusLabel } from '../../lib/checkout';
import { formatWhen } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { Ticket } from '../../lib/types';

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return globalThis.btoa(bin);
}

export default function TicketDetail() {
  const { ticketId } = useLocalSearchParams<{ ticketId: string }>();
  const { user } = useSession();
  const [qrUri, setQrUri] = useState<string | null>(null);
  const [qrError, setQrError] = useState('');
  const [busy, setBusy] = useState(false);
  const ticket = useQuery({ queryKey: ['ticket', ticketId, user?.id], enabled: !!user,
    queryFn: () => api<Ticket>(`/tickets/${ticketId}`, { auth: true }) });
  const valid = ticket.data?.state === 'ISSUED' && !ticket.data?.checkin_blocked;
  useEffect(() => {
    if (!user || !valid) return;
    let live = true;
    apiBinary(`/tickets/${ticketId}/qr.png`)
      .then((buf) => { if (live) setQrUri(`data:image/png;base64,${toBase64(buf)}`); })
      .catch((e) => { if (live) setQrError(friendlyError(e)); });
    return () => { live = false; };
  }, [user, ticketId, valid]);

  if (ticket.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (!user || ticket.isError || !ticket.data)
    return <StateView kind="error" title="Ticket not found"
      body="This ticket may belong to another account." action="My tickets"
      onAction={() => router.replace('/(tabs)/tickets')} />;
  const t = ticket.data;
  const sharePdf = async () => {
    setBusy(true);
    try {
      const buf = await apiBinary(`/tickets/${ticketId}/pdf`);
      const uri = `${FileSystem.cacheDirectory}ventora-ticket-${t.booking_reference}.pdf`;
      await FileSystem.writeAsStringAsync(uri, toBase64(buf),
        { encoding: FileSystem.EncodingType.Base64 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
      else Alert.alert('Saved', `Ticket PDF saved to ${uri}`);
    } catch (e) { Alert.alert('Could not get PDF', friendlyError(e)); }
    finally { setBusy(false); }
  };
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <ScreenTitle title={t.event_title ?? 'Ticket'}
        sub={`${t.label} · ${t.venue_name ?? ''}${t.venue_city ? `, ${t.venue_city}` : ''}`} />
      {t.starts_at ? <Text style={s.meta}>{formatWhen(t.starts_at, t.timezone ?? 'UTC')}</Text> : null}
      <Card>
        <Text style={[s.status, !valid && s.dim]}>{ticketStatusLabel(t.state, t.checkin_blocked)}</Text>
        {valid ? (qrUri
          ? <Image source={{ uri: qrUri }} style={s.qr} accessibilityLabel="Entry QR code" />
          : <Text style={s.meta}>{qrError || 'Loading QR…'}</Text>)
          : <Text style={s.meta}>No entry QR is shown for a ticket that is not valid.</Text>}
        <Text style={s.meta}>Booking {t.booking_reference} · Ticket {t.ordinal}</Text>
        <Text style={s.meta}>Signed QR — present at entry. Keep it private; anyone with the code could try to use it first.</Text>
      </Card>
      <PrimaryButton label={busy ? 'Preparing…' : 'Download / share PDF'} onPress={busy ? undefined : sharePdf} />
      <GhostButton label="View order" onPress={() => router.push(`/orders/${t.order_id}`)} />
      <GhostButton label="All tickets" onPress={() => router.replace('/(tabs)/tickets')} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 14, alignItems: 'stretch' },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21, marginTop: 8 },
  status: { color: colors.success, fontFamily: fonts.bodySemi, fontSize: 16, marginBottom: 12 },
  dim: { color: colors.warning },
  qr: { width: 240, height: 240, alignSelf: 'center', backgroundColor: '#fff', borderRadius: radius.card },
});
