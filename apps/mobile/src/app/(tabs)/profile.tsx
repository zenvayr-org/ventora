import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { router } from 'expo-router';
import { GhostButton, PrimaryButton, ScreenTitle } from '../../components/ui';
import { useSession } from '../../features/session';
import { api, friendlyError } from '../../lib/api';
import { colors, fonts, radius } from '../../theme/tokens';

export default function Profile() {
  const { status, user, signOut, refreshProfile } = useSession();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [msg, setMsg] = useState('');
  if (status === 'restoring') return <ActivityIndicator color={colors.accent} size="large" style={{ marginTop: 60 }} />;
  if (status !== 'signedIn' || !user) {
    return (
      <ScrollView style={s.page} contentContainerStyle={s.content}>
        <ScreenTitle title="Profile" sub="Guest browsing is on. Sign in to book, save events and see tickets." />
        <PrimaryButton label="Sign in" onPress={() => router.push('/auth/sign-in')} />
        <GhostButton label="Create account" onPress={() => router.push('/auth/register')} />
      </ScrollView>
    );
  }
  const save = async () => {
    try {
      await api('/users/me', { method: 'PATCH', auth: true,
        body: { display_name: (name || user.display_name).trim(), city: (city || user.city || '') || null } });
      await refreshProfile(); setMsg('Profile updated.');
    } catch (e) { setMsg(friendlyError(e)); }
  };
  const doSignOut = async () => {
    const { serverRevoked } = await signOut();
    Alert.alert('Signed out', serverRevoked
      ? 'You are signed out on this device.'
      : 'Signed out on this device. Server sign-out could not be confirmed (offline?).');
    router.replace('/(tabs)');
  };
  return (
    <ScrollView style={s.page} contentContainerStyle={s.content}>
      <ScreenTitle title={user.display_name} sub={user.email} />
      <Text style={s.label}>Display name</Text>
      <TextInput value={name} onChangeText={setName} placeholder={user.display_name}
        placeholderTextColor={colors.secondary} style={s.input} />
      <Text style={s.label}>City</Text>
      <TextInput value={city} onChangeText={setCity} placeholder={user.city ?? 'City'}
        placeholderTextColor={colors.secondary} style={s.input} />
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
      <PrimaryButton label="Save profile" onPress={save} />
      <Pressable accessibilityRole="button" style={s.row} onPress={() => router.push('/(tabs)/saved')}>
        <Text style={s.rowText}>Saved events</Text><Text style={s.chev}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.row} onPress={() => router.push('/orders')}>
        <Text style={s.rowText}>Orders</Text><Text style={s.chev}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.row} onPress={() => router.push('/notifications')}>
        <Text style={s.rowText}>Notifications</Text><Text style={s.chev}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.row} onPress={() => router.push('/staff')}>
        <Text style={s.rowText}>Staff mode</Text><Text style={s.chev}>›</Text>
      </Pressable>
      <GhostButton label="Sign out" onPress={doSignOut} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 20, gap: 8 },
  label: { color: colors.text, fontFamily: fonts.bodyMedium, marginTop: 16 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.button,
    color: colors.text, minHeight: 52, paddingHorizontal: 14, fontFamily: fonts.body },
  msg: { color: colors.accent, fontFamily: fonts.body, marginTop: 10 },
  row: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card,
    minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  rowText: { color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 16 },
  chev: { color: colors.secondary, fontSize: 22 },
});
