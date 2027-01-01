import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { colors, fonts, radius } from '../theme/tokens';
import { eventCover, formatMoney, formatWhen } from '../lib/media';
import type { EventItem } from '../lib/types';

export function EventCard({ event, saved, onToggleSave }: {
  event: EventItem; saved?: boolean; onToggleSave?: (e: EventItem) => void;
}) {
  const occ = event.next_occurrence;
  const cover = eventCover(event);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={event.title}
      onPress={() => router.push(`/events/${event.slug}`)} style={s.card}>
      {cover
        ? <Image source={{ uri: cover }} style={s.img} contentFit="cover" transition={200} accessibilityLabel={event.title} />
        : <View style={[s.img, s.fallback]}><Text style={s.fallbackText}>VENTORA.</Text></View>}
      <View style={s.body}>
        <View style={s.row}>
          <Text style={s.title}>{event.title}</Text>
          {onToggleSave ? (
            <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove from saved' : 'Save event'}
              onPress={() => onToggleSave(event)} style={s.heart} hitSlop={8}>
              <Heart size={22} color={saved ? colors.primary : colors.secondary} fill={saved ? colors.primary : 'transparent'} />
            </Pressable>) : null}
        </View>
        {event.category ? <Text style={s.meta}>{event.category.name}</Text> : null}
        {occ ? <Text style={s.meta}>{formatWhen(occ.starts_at, occ.timezone)}</Text> : null}
        {occ?.venue ? <Text style={s.meta}>{occ.venue.name} · {occ.venue.city}</Text> : null}
        {occ?.min_price_minor != null
          ? <Text style={s.price}>From {formatMoney(occ.min_price_minor, occ.currency)}</Text> : null}
        {occ && occ.sales_status !== 'ON_SALE'
          ? <Text style={s.status}>{occ.sales_status.replace('_', ' ')}</Text> : null}
      </View>
    </Pressable>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, overflow: 'hidden', marginBottom: 16 },
  img: { width: '100%', aspectRatio: 16 / 9 },
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised },
  fallbackText: { color: colors.secondary, fontFamily: fonts.heading, fontSize: 20 },
  body: { padding: 16, gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  title: { color: colors.text, fontFamily: fonts.heading, fontSize: 20, flex: 1 },
  heart: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  meta: { color: colors.secondary, fontFamily: fonts.body, fontSize: 14 },
  price: { color: colors.accent, fontFamily: fonts.bodySemi, marginTop: 6 },
  status: { color: colors.warning, fontFamily: fonts.bodySemi, marginTop: 4 },
});
