import { ActivityIndicator, FlatList, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { EventCard } from '../../components/EventCard';
import { StateView } from '../../components/ui';
import { useOrganizer } from '../../features/catalog';
import { friendlyError } from '../../lib/api';
import { colors, fonts } from '../../theme/tokens';

export default function Organizer() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const org = useOrganizer(slug);
  if (org.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (org.isError || !org.data) {
    return <StateView kind="error" title="Organizer not found" body={friendlyError(org.error)}
      action="Back to Explore" onAction={() => router.replace('/(tabs)')} />;
  }
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={org.data.events}
      keyExtractor={(e) => e.id} renderItem={({ item }) => <EventCard event={item} />}
      ListHeaderComponent={<Text style={s.title}>{org.data.name}</Text>}
      ListEmptyComponent={<StateView kind="empty" title="No upcoming events" body="Events from this organizer will appear here." />} />
  );
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20 },
  title: { color: colors.text, fontFamily: fonts.heading, fontSize: 28, marginBottom: 16 } });
