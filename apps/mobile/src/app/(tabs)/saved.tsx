import { ActivityIndicator, FlatList, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { EventCard } from '../../components/EventCard';
import { StateView } from '../../components/ui';
import { useFavorites, useToggleFavorite } from '../../features/catalog';
import { useSession } from '../../features/session';
import { friendlyError } from '../../lib/api';
import { colors } from '../../theme/tokens';

export default function Saved() {
  const { status } = useSession();
  const favorites = useFavorites();
  const toggle = useToggleFavorite();
  if (status === 'restoring') return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (status !== 'signedIn') {
    return <StateView kind="empty" title="Sign in to see saved events"
      body="Saved events stay with your account across web and mobile."
      action="Sign in" onAction={() => router.push({ pathname: '/auth/sign-in', params: { next: '/(tabs)/saved' } })} />;
  }
  if (favorites.isLoading) return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (favorites.isError) {
    return <StateView kind="error" title="Could not load saved events" body={friendlyError(favorites.error)}
      action="Retry" onAction={() => favorites.refetch()} />;
  }
  return (
    <FlatList style={s.page} contentContainerStyle={s.content} data={favorites.data ?? []}
      keyExtractor={(e) => e.id}
      renderItem={({ item }) => (
        <EventCard event={item} saved onToggleSave={(e) => toggle.mutate({ event: e, saved: true })} />
      )}
      ListEmptyComponent={<StateView kind="empty" title="Nothing saved yet"
        body="Tap the heart on an event and it will appear here."
        action="Explore events" onAction={() => router.push('/(tabs)')} />}
    />
  );
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20 } });
