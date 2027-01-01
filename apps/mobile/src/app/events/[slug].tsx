import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Heart, Share2 } from 'lucide-react-native';
import { PrimaryButton, StateView } from '../../components/ui';
import { useEvent, useFavorites, useToggleFavorite } from '../../features/catalog';
import { useSession } from '../../features/session';
import { friendlyError } from '../../lib/api';
import { config } from '../../lib/config';
import { eventCover, formatMoney, formatWhen } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';

export default function EventDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const event = useEvent(slug);
  const { status } = useSession();
  const favorites = useFavorites();
  const toggle = useToggleFavorite();
  const [occId, setOccId] = useState<string | null>(null);
  if (event.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (event.isError || !event.data) {
    return <StateView kind="error" title="Event not found" body={friendlyError(event.error)}
      action="Back to Explore" onAction={() => router.replace('/(tabs)')} />;
  }
  const e = event.data;
  const occurrences = e.occurrences?.length ? e.occurrences : e.next_occurrence ? [e.next_occurrence] : [];
  const occ = occurrences.find((o) => o.id === occId) ?? occurrences[0];
  const saved = (favorites.data ?? []).some((f) => f.id === e.id);
  const cover = eventCover(e);
  const bookable = occ?.sales_status === 'ON_SALE' && occ.ticket_types.length > 0;
  const choose = () => {
    if (!occ) return;
    const target = `/booking/${occ.id}/select`;
    if (status !== 'signedIn') router.push({ pathname: '/auth/sign-in', params: { next: target } });
    else router.push(target as never);
  };
  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={s.content}>
        {cover ? <Image source={{ uri: cover }} style={s.img} contentFit="cover" /> : null}
        <View style={s.row}>
          <Text style={s.title}>{e.title}</Text>
          <Pressable accessibilityLabel={saved ? 'Remove from saved' : 'Save event'} style={s.iconBtn}
            onPress={() => status === 'signedIn'
              ? toggle.mutate({ event: e, saved })
              : router.push({ pathname: '/auth/sign-in', params: { next: `/events/${e.slug}` } })}>
            <Heart size={24} color={saved ? colors.primary : colors.secondary} fill={saved ? colors.primary : 'transparent'} />
          </Pressable>
          <Pressable accessibilityLabel="Share event" style={s.iconBtn}
            onPress={() => Share.share({ message: `${e.title} — ${config.webOrigin}/events/${e.slug}` })}>
            <Share2 size={24} color={colors.secondary} />
          </Pressable>
        </View>
        {e.category ? <Text style={s.meta}>{e.category.name}</Text> : null}
        {e.organization ? (
          <Pressable style={s.linkBtn} onPress={() => router.push(`/organizers/${e.organization!.slug}`)}>
            <Text style={s.link}>By {e.organization.name}</Text>
          </Pressable>) : null}
        <Text style={s.body}>{e.description}</Text>
        <Text style={s.section}>Performances</Text>
        {occurrences.map((o) => (
          <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ selected: occ?.id === o.id }}
            onPress={() => setOccId(o.id)} style={[s.occ, occ?.id === o.id && s.occActive]}>
            <Text style={s.occTitle}>{formatWhen(o.starts_at, o.timezone)}</Text>
            {o.venue ? <Text style={s.meta}>{o.venue.name} · {o.venue.city}</Text> : null}
            <Text style={s.meta}>{o.sales_status.replace('_', ' ')}
              {o.min_price_minor != null ? ` · From ${formatMoney(o.min_price_minor, o.currency)}` : ''}</Text>
            {o.ticket_types.map((t) => (
              <Text key={t.id} style={s.meta}>{t.name}: {formatMoney(t.price_minor, o.currency)}
                {t.available_quantity != null ? ` · ${t.available_quantity} available` : ''}</Text>
            ))}
          </Pressable>
        ))}
        {e.policy_text ? <><Text style={s.section}>Good to know</Text><Text style={s.body}>{e.policy_text}</Text></> : null}
      </ScrollView>
      <View style={s.footer}>
        {occ && !bookable ? <Text style={s.notice}>Booking is {occ.sales_status.replace('_', ' ').toLowerCase()} for this performance.</Text> : null}
        <PrimaryButton label={occ?.ticket_types.some((t) => t.kind !== 'GENERAL_ADMISSION') ? 'Choose seats' : 'Choose tickets'}
          onPress={bookable ? choose : undefined} />
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, paddingBottom: 24 },
  img: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.large, marginBottom: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { color: colors.text, fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, flex: 1 },
  iconBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  meta: { color: colors.secondary, fontFamily: fonts.body, marginTop: 4 },
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  link: { color: colors.accent, fontFamily: fonts.bodySemi },
  body: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 23, marginTop: 12 },
  section: { color: colors.text, fontFamily: fonts.heading, fontSize: 20, marginTop: 24, marginBottom: 12 },
  occ: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: 16, marginBottom: 12 },
  occActive: { borderColor: colors.primary },
  occTitle: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  footer: { padding: 20, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
  notice: { color: colors.warning, fontFamily: fonts.bodyMedium, textAlign: 'center' },
});
