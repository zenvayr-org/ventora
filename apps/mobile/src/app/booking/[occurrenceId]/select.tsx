import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Svg, { Circle, G, Text as SvgText } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { PrimaryButton, StateView } from '../../../components/ui';
import { useSession } from '../../../features/session';
import { api, ApiError, friendlyError } from '../../../lib/api';
import { formatMoney, formatWhen } from '../../../lib/media';
import { emptySelection, pruneUnavailable, setGa, toggleSeat, totalCount, type Selection } from '../../../lib/selection';
import { colors, fonts, radius } from '../../../theme/tokens';
import type { Hold, Inventory } from '../../../lib/types';

const MAX_TICKETS = 8; // server default; server rejects above its configured limit

export default function Select() {
  const { occurrenceId } = useLocalSearchParams<{ occurrenceId: string }>();
  const { status, user } = useSession();
  const [sel, setSel] = useState<Selection>(emptySelection);
  const [listMode, setListMode] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const versionRef = useRef(0);

  const inventory = useQuery({
    queryKey: ['inventory', occurrenceId],
    queryFn: () => api<Inventory>(`/occurrences/${occurrenceId}/inventory`),
    refetchInterval: 15_000,
  });
  const inv = inventory.data;

  useFocusEffect(useCallback(() => { inventory.refetch(); }, [])); // eslint-disable-line
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') inventory.refetch(); });
    return () => sub.remove();
  }, []); // eslint-disable-line

  useEffect(() => {
    if (!inv) return;
    if (inv.version < versionRef.current) return;
    versionRef.current = inv.version;
    const available = new Set(inv.seats.filter((x) => x.state === 'AVAILABLE').map((x) => x.seat_id));
    setSel((prev) => {
      const { sel: next, lost } = pruneUnavailable(prev, available);
      if (lost.length) {
        const labels = inv.seats.filter((x) => lost.includes(x.seat_id))
          .map((x) => `${x.row_label}${x.seat_label}`).join(', ');
        setNotice(`Some seats were just taken — ${labels} is no longer available. Your other choices are kept.`);
      }
      return next;
    });
  }, [inv]);

  const typeById = useMemo(() => new Map((inv?.occurrence.ticket_types ?? []).map((t) => [t.id, t])), [inv]);
  const subtotal = useMemo(() => {
    if (!inv) return 0;
    const seatSum = inv.seats.filter((x) => sel.seatIds.includes(x.seat_id))
      .reduce((a, x) => a + (typeById.get(x.ticket_type_id)?.price_minor ?? 0), 0);
    const gaSum = Object.entries(sel.ga).reduce((a, [id, q]) => a + q * (typeById.get(id)?.price_minor ?? 0), 0);
    return seatSum + gaSum;
  }, [inv, sel, typeById]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 12,
    onPanResponderMove: (_e, g) => setOffset((o) => ({ x: o.x + g.dx / 20, y: o.y + g.dy / 20 })),
  })).current;

  if (inventory.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (inventory.isError || !inv) {
    return <StateView kind="error" title="Could not load availability" body={friendlyError(inventory.error)}
      action="Retry" onAction={() => inventory.refetch()} />;
  }
  const occ = inv.occurrence;
  const gaTypes = occ.ticket_types.filter((t) => t.kind === 'GENERAL_ADMISSION');
  const bounds = inv.seats.reduce((b, x) => ({
    minX: Math.min(b.minX, x.x), maxX: Math.max(b.maxX, x.x),
    minY: Math.min(b.minY, x.y), maxY: Math.max(b.maxY, x.y),
  }), { minX: 0, maxX: 100, minY: 0, maxY: 100 });
  const W = Math.max(bounds.maxX - bounds.minX + 40, 100);
  const H = Math.max(bounds.maxY - bounds.minY + 40, 100);

  const reserve = async () => {
    if (totalCount(sel) === 0) { setNotice('Select at least one ticket.'); return; }
    if (status !== 'signedIn') {
      router.push({ pathname: '/auth/sign-in', params: { next: `/booking/${occurrenceId}/select` } });
      return;
    }
    setBusy(true); setNotice('');
    const payload = {
      occurrence_id: occurrenceId, seat_ids: sel.seatIds,
      ga_items: Object.entries(sel.ga).filter(([, q]) => q > 0)
        .map(([ticket_type_id, quantity]) => ({ ticket_type_id, quantity })),
    };
    const attemptKey = `ventora.hold_attempt.${user?.id}.${occurrenceId}`;
    try {
      const fingerprint = JSON.stringify(payload);
      const stored = await AsyncStorage.getItem(attemptKey);
      let attempt = stored ? JSON.parse(stored) : null;
      if (!attempt || attempt.fingerprint !== fingerprint) {
        attempt = { key: `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, fingerprint };
        await AsyncStorage.setItem(attemptKey, JSON.stringify(attempt));
      }
      const hold = await api<Hold>('/holds', {
        method: 'POST', auth: true, body: payload, idempotencyKey: attempt.key,
      });
      await AsyncStorage.removeItem(attemptKey);
      await AsyncStorage.setItem(`ventora.hold.${user?.id}`, hold.id);
      router.replace(`/holds/${hold.id}`);
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'SEAT_UNAVAILABLE' || e.code === 'INVENTORY_CONFLICT')) {
        await inventory.refetch();
        setNotice('Availability changed. Review your selection and try again.');
      } else setNotice(friendlyError(e));
    } finally { setBusy(false); }
  };

  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.title}>{inv.event.title}</Text>
        <Text style={s.meta}>{formatWhen(occ.starts_at, occ.timezone)}
          {occ.venue ? ` · ${occ.venue.name}` : ''}</Text>
        <Text style={s.meta}>Step 1 of 2 · Choose tickets</Text>
        {notice ? <Text style={s.notice}>{notice}</Text> : null}

        {inv.seats.length > 0 && (
          <>
            <View style={s.toolbar}>
              <Pressable style={s.toolBtn} onPress={() => setListMode(!listMode)}>
                <Text style={s.toolText}>{listMode ? 'Map view' : 'List view'}</Text>
              </Pressable>
              {!listMode && <>
                <Pressable style={s.toolBtn} accessibilityLabel="Zoom in"
                  onPress={() => setScale(Math.min(3, scale + 0.5))}><Text style={s.toolText}>+</Text></Pressable>
                <Pressable style={s.toolBtn} accessibilityLabel="Zoom out"
                  onPress={() => setScale(Math.max(1, scale - 0.5))}><Text style={s.toolText}>−</Text></Pressable>
                <Pressable style={s.toolBtn} onPress={() => { setScale(1); setOffset({ x: 0, y: 0 }); }}>
                  <Text style={s.toolText}>Reset</Text></Pressable>
              </>}
            </View>
            <Text style={s.legend}>● VIP  ● Standard  ● Selected  ● Unavailable</Text>
            {listMode ? (
              <View>
                {inv.seats.map((seat) => {
                  const t = typeById.get(seat.ticket_type_id);
                  const available = seat.state === 'AVAILABLE';
                  const selected = sel.seatIds.includes(seat.seat_id);
                  return (
                    <Pressable key={seat.seat_id} disabled={!available} accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected, disabled: !available }}
                      accessibilityLabel={`Row ${seat.row_label} seat ${seat.seat_label}, ${t?.name ?? ''}, ${available ? 'available' : 'unavailable'}`}
                      onPress={() => setSel(toggleSeat(sel, seat.seat_id, MAX_TICKETS))}
                      style={[s.listRow, selected && s.listRowActive, !available && s.listRowOff]}>
                      <Text style={s.listText}>Row {seat.row_label} · Seat {seat.seat_label}
                        {seat.accessible ? ' · Accessible' : ''} · {t?.name}
                        {t ? ` · ${formatMoney(t.price_minor, inv.currency)}` : ''}
                        {selected ? ' · Selected ✓' : available ? '' : ' · Unavailable'}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View {...pan.panHandlers} style={s.mapWrap}>
                <Svg width="100%" height={Math.min(420, H * 2)} viewBox={`${bounds.minX - 20} ${bounds.minY - 20} ${W} ${H}`}>
                  <G transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}>
                    {inv.seats.map((seat) => {
                      const t = typeById.get(seat.ticket_type_id);
                      const available = seat.state === 'AVAILABLE';
                      const selected = sel.seatIds.includes(seat.seat_id);
                      const fill = selected ? colors.seatSelected
                        : !available ? colors.seatUnavailable
                        : t?.name.toLowerCase().includes('vip') ? colors.seatVIP : colors.seatStandard;
                      return (
                        <G key={seat.seat_id} onPress={available
                          ? () => setSel(toggleSeat(sel, seat.seat_id, MAX_TICKETS)) : undefined}>
                          <Circle cx={seat.x} cy={seat.y} r={9} fill={fill} />
                          <SvgText x={seat.x} y={seat.y + 3} fontSize={8} fill="#fff" textAnchor="middle">
                            {selected ? '✓' : seat.seat_label}
                          </SvgText>
                        </G>
                      );
                    })}
                  </G>
                </Svg>
              </View>
            )}
          </>
        )}

        {gaTypes.map((t) => {
          const available = inv.ga.find((g) => g.ticket_type_id === t.id)?.available ?? t.available_quantity;
          const qty = sel.ga[t.id] ?? 0;
          return (
            <View key={t.id} style={s.gaRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.gaName}>{t.name}</Text>
                <Text style={s.meta}>{formatMoney(t.price_minor, inv.currency)} · {available} remaining</Text>
              </View>
              <Pressable accessibilityLabel={`Decrease ${t.name}`} style={s.stepBtn}
                onPress={() => setSel(setGa(sel, t.id, qty - 1, MAX_TICKETS, available))}>
                <Text style={s.stepText}>−</Text></Pressable>
              <Text style={s.qty}>{qty}</Text>
              <Pressable accessibilityLabel={`Increase ${t.name}`} style={s.stepBtn}
                onPress={() => setSel(setGa(sel, t.id, qty + 1, MAX_TICKETS, available))}>
                <Text style={s.stepText}>+</Text></Pressable>
            </View>
          );
        })}
      </ScrollView>
      <View style={s.footer}>
        <Text style={s.summary}>{totalCount(sel)} ticket{totalCount(sel) === 1 ? '' : 's'} · {formatMoney(subtotal, inv.currency)}</Text>
        <PrimaryButton label={busy ? 'Reserving…' : status === 'signedIn' ? 'Reserve' : 'Sign in to reserve'}
          onPress={busy ? undefined : reserve} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, paddingBottom: 24 },
  title: { color: colors.text, fontFamily: fonts.heading, fontSize: 26 },
  meta: { color: colors.secondary, fontFamily: fonts.body, marginTop: 4 },
  notice: { color: colors.warning, fontFamily: fonts.bodyMedium, marginTop: 12, lineHeight: 21 },
  toolbar: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  toolBtn: { minHeight: 48, minWidth: 52, paddingHorizontal: 14, borderRadius: radius.button,
    backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  toolText: { color: colors.text, fontFamily: fonts.bodySemi },
  legend: { color: colors.secondary, fontFamily: fonts.body, marginBottom: 10 },
  mapWrap: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 8 },
  listRow: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1,
    borderColor: colors.border, borderRadius: radius.button, marginBottom: 8, backgroundColor: colors.surface },
  listRowActive: { borderColor: colors.seatSelected },
  listRowOff: { opacity: 0.45 },
  listText: { color: colors.text, fontFamily: fonts.body },
  gaRow: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, marginTop: 16 },
  gaName: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  stepBtn: { width: 52, height: 52, borderRadius: radius.button, backgroundColor: colors.raised,
    alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.text, fontSize: 26 },
  qty: { color: colors.text, fontFamily: fonts.heading, fontSize: 24, minWidth: 32, textAlign: 'center' },
  footer: { padding: 20, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  summary: { color: colors.text, fontFamily: fonts.bodySemi, textAlign: 'center' },
});
