import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GhostButton, PrimaryButton, ScreenTitle } from '../components/ui';
import { colors } from '../theme/tokens';

export default function Welcome() {
  const dismiss = async (go: () => void) => {
    await AsyncStorage.setItem('ventora.welcome_dismissed', '1').catch(() => {});
    go();
  };
  return (
    <View style={s.page}>
      <ScreenTitle title="Welcome to VENTORA" sub="Discover events, book seats, carry your ticket." />
      <PrimaryButton label="Explore events" onPress={() => dismiss(() => router.replace('/(tabs)'))} />
      <GhostButton label="Sign in" onPress={() => dismiss(() => router.push('/auth/sign-in'))} />
    </View>
  );
}
const s = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.background, padding: 24, justifyContent: 'center' } });
