import { ActivityIndicator, FlatList, StyleSheet, Text } from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { EventCard } from '../../components/EventCard';
import { StateView } from '../../components/ui';
import { useVenue } from '../../features/catalog';
import { friendlyError } from '../../lib/api';
import { venueImage } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';

export default function VenueDetail() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const venue = useVenue(slug);
  if (venue.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (venue.isError || !venue.data) {
    return <StateView kind="error" title="Venue not found" body={friendlyError(venue.error)}
      action="Back to Explore" onAction={() => router.replace('/(tabs)')} />;
  }
  const v = venue.data; const img = venueImage(v);
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={v.events ?? []}
      keyExtractor={(e) => e.id} renderItem={({ item }) => <EventCard event={item} />}
      ListHeaderComponent={<>
        {img ? <Image source={{ uri: img }} style={s.img} contentFit="cover" /> : null}
        <Text style={s.title}>{v.name}</Text>
        <Text style={s.meta}>{v.address} · {v.city}</Text>
        {v.description ? <Text style={s.body}>{v.description}</Text> : null}
        <Text style={s.section}>Upcoming events</Text>
      </>}
      ListEmptyComponent={<StateView kind="empty" title="No upcoming events"
        body="Events at this venue will appear here." action="Explore events"
        onAction={() => router.push('/(tabs)')} />}
    />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20 },
  img: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.large, marginBottom: 18 },
  title: { color: colors.text, fontFamily: fonts.heading, fontSize: 28 },
  meta: { color: colors.secondary, fontFamily: fonts.body, marginTop: 6 },
  body: { color: colors.secondary, fontFamily: fonts.body, lineHeight: 23, marginTop: 12 },
  section: { color: colors.text, fontFamily: fonts.heading, fontSize: 20, marginVertical: 16 },
});
