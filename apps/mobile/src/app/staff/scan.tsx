import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { GhostButton, PrimaryButton, ScreenTitle, StateView } from '../../components/ui';
import { api, friendlyError } from '../../lib/api';
import { checkinOutcomeCopy } from '../../lib/checkout';
import { colors, fonts, radius } from '../../theme/tokens';
import type { CheckinResult } from '../../lib/types';

type Outcome = { title: string; body: string; ok: boolean };

export default function StaffScan() {
  const { occurrenceId, title } = useLocalSearchParams<{ occurrenceId: string; title?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const lastKey = useRef<{ credential: string; key: string } | null>(null);

  if (!permission)
    return <StateView kind="loading" title="Camera" body="Checking camera permission…" />;
  if (!permission.granted)
    return <StateView kind="empty" title="Camera access needed"
      body={permission.canAskAgain
        ? 'VENTORA uses the camera only to scan ticket QR codes at entry.'
        : 'Camera permission is off. Enable it in phone settings to scan tickets.'}
      action={permission.canAskAgain ? 'Allow camera' : 'Back'}
      onAction={permission.canAskAgain ? requestPermission : () => router.back()} />;

  const onScan = async ({ data }: { data: string }) => {
    if (locked.current || busy) return; // pause after first read
    locked.current = true; setBusy(true); setOutcome(null);
    // Same credential retry reuses its idempotency key; a new scan gets a new key.
    if (lastKey.current?.credential !== data)
      lastKey.current = { credential: data,
        key: `scan-${occurrenceId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}` };
    try {
      const result = await api<CheckinResult>('/check-ins', { method: 'POST', auth: true,
        idempotencyKey: lastKey.current.key,
        body: { occurrence_id: occurrenceId, credential: data } });
      setOutcome(checkinOutcomeCopy(result.outcome));
    } catch (e) {
      // Offline/uncertain: never authorize entry without a server decision.
      setOutcome({ title: 'Not verified', ok: false,
        body: `No server decision (${friendlyError(e)}). Do not admit. Check connection and scan again.` });
    } finally { setBusy(false); }
  };
  const scanAgain = () => { setOutcome(null); locked.current = false; };

  return (
    <View style={s.page}>
      <View style={s.head}>
        <ScreenTitle title={title ?? 'Scan tickets'} sub="Point the camera at the ticket QR code." />
      </View>
      <View style={s.cameraWrap}>
        <CameraView style={s.camera} facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={outcome || busy ? undefined : onScan} />
      </View>
      <View style={s.panel}>
        {busy ? <Text style={s.meta}>Verifying with server…</Text> : null}
        {outcome ? (
          <View style={[s.outcome, outcome.ok ? s.okBox : s.badBox]}>
            <Text style={[s.outcomeTitle, outcome.ok ? s.ok : s.bad]}>{outcome.title}</Text>
            <Text style={s.meta}>{outcome.body}</Text>
          </View>
        ) : null}
        {outcome ? <PrimaryButton label="Scan next ticket" onPress={scanAgain} /> : null}
        <GhostButton label="Done" onPress={() => router.back()} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  head: { padding: 20, paddingBottom: 8 },
  cameraWrap: { marginHorizontal: 20, borderRadius: radius.large, overflow: 'hidden', aspectRatio: 1 },
  camera: { flex: 1 },
  panel: { padding: 20, gap: 10 },
  meta: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 21 },
  outcome: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 6 },
  okBox: { borderColor: colors.success, backgroundColor: colors.surface },
  badBox: { borderColor: colors.error, backgroundColor: colors.surface },
  outcomeTitle: { fontFamily: fonts.heading, fontSize: 26 },
  ok: { color: colors.success }, bad: { color: colors.error },
});
