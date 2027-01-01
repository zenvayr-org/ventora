import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { EventCard } from '../../components/EventCard';
import { StateView } from '../../components/ui';
import { useCategories, useEvents, useFavorites, useToggleFavorite, useVenues } from '../../features/catalog';
import { useSession } from '../../features/session';
import { friendlyError } from '../../lib/api';
import { venueImage } from '../../lib/media';
import { colors, fonts, radius } from '../../theme/tokens';
import type { EventItem } from '../../lib/types';

export default function Explore() {
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const categories = useCategories();
  const events = useEvents({ category, q: debouncedQ || undefined });
  const venues = useVenues();
  const { status } = useSession();
  const favorites = useFavorites();
  const toggle = useToggleFavorite();
  const savedIds = useMemo(() => new Set((favorites.data ?? []).map((e) => e.id)), [favorites.data]);
  const items = useMemo(() => {
    const seen = new Set<string>(); const out: EventItem[] = [];
    for (const page of events.data?.pages ?? []) for (const e of page.items) {
      if (!seen.has(e.id)) { seen.add(e.id); out.push(e); }
    }
    return out;
  }, [events.data]);

  const onToggleSave = (event: EventItem) => {
    if (status !== 'signedIn') {
      router.push({ pathname: '/auth/sign-in', params: { next: `/events/${event.slug}` } });
      return;
    }
    toggle.mutate({ event, saved: savedIds.has(event.id) });
  };

  return (
    <FlatList
      style={s.page} contentContainerStyle={s.content} data={items} keyExtractor={(e) => e.id}
      renderItem={({ item }) => <EventCard event={item} saved={savedIds.has(item.id)} onToggleSave={onToggleSave} />}
      onEndReached={() => { if (events.hasNextPage && !events.isFetchingNextPage) events.fetchNextPage(); }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={(
        <View>
          <Text style={s.logo}>VENTORA<Text style={{ color: colors.primary }}>.</Text></Text>
          <Text style={s.h}>Find your next night out</Text>
          <TextInput value={q} placeholder="Search events by title" placeholderTextColor={colors.secondary}
            style={s.search} returnKeyType="search"
            onChangeText={(t) => { setQ(t); setTimeout(() => setDebouncedQ(t.trim()), 300); }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            <Chip label="All events" active={!category} onPress={() => setCategory(undefined)} />
            {(categories.data ?? []).map((c) => (
              <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(c.slug)} />
            ))}
          </ScrollView>
          {venues.data?.length ? (
            <View style={s.venueBlock}>
              <Text style={s.section}>Venues</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
                {venues.data.map((v) => {
                  const img = venueImage(v);
                  return (
                    <Pressable key={v.slug} style={s.venueCard} accessibilityRole="button" accessibilityLabel={v.name}
                      onPress={() => router.push(`/venues/${v.slug}`)}>
                      {img ? <Image source={{ uri: img }} style={s.venueImg} contentFit="cover" /> : null}
                      <Text style={s.venueName}>{v.name}</Text>
                      <Text style={s.meta}>{v.city}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          <Text style={s.section}>Upcoming events</Text>
        </View>
      )}
      ListEmptyComponent={events.isLoading
        ? <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 40 }} />
        : events.isError
          ? <StateView kind="error" title="Could not load events" body={friendlyError(events.error)}
              action="Retry" onAction={() => events.refetch()} />
          : <StateView kind="empty" title="No events found" body="Try another search or category."
              action="Clear filters" onAction={() => { setCategory(undefined); setQ(''); setDebouncedQ(''); }} />}
      ListFooterComponent={events.isFetchingNextPage
        ? <ActivityIndicator color={colors.accent} style={{ margin: 16 }} /> : undefined}
    />
  );
}
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
      style={[s.chip, active && s.chipActive]}>
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, paddingBottom: 32 },
  logo: { color: colors.text, fontFamily: fonts.heading, fontSize: 24, marginBottom: 16 },
  h: { color: colors.text, fontFamily: fonts.heading, fontSize: 30, lineHeight: 36 },
  search: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.button,
    color: colors.text, minHeight: 52, paddingHorizontal: 14, marginVertical: 16, fontFamily: fonts.body },
  chips: { gap: 10, paddingBottom: 8 },
  chip: { minHeight: 48, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.surface, justifyContent: 'center' },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.secondary, fontFamily: fonts.bodySemi },
  chipTextActive: { color: '#fff' },
  section: { color: colors.text, fontFamily: fonts.heading, fontSize: 20, marginVertical: 14 },
  venueBlock: { marginTop: 8 },
  venueCard: { width: 200, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, overflow: 'hidden', paddingBottom: 12 },
  venueImg: { width: '100%', height: 110 },
  venueName: { color: colors.text, fontFamily: fonts.bodySemi, paddingHorizontal: 12, marginTop: 10 },
  meta: { color: colors.secondary, fontFamily: fonts.body, paddingHorizontal: 12 },
});
