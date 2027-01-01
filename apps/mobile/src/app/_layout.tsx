import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { colors } from '../theme/tokens';
import { SessionProvider } from '../features/session';

export { ErrorBoundary } from 'expo-router';
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({ SpaceGrotesk_500Medium, SpaceGrotesk_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 2, staleTime: 30_000 } },
  }));
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => {}); }, [loaded, error]);
  if (!loaded && !error) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <StatusBar style="light" />
            <Stack screenOptions={{
              headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: 'SpaceGrotesk_700Bold' },
              contentStyle: { backgroundColor: colors.background },
            }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="welcome" options={{ headerShown: false }} />
              <Stack.Screen name="search" options={{ title: 'Search events' }} />
              <Stack.Screen name="events/[slug]" options={{ title: 'Event' }} />
              <Stack.Screen name="venues/[slug]" options={{ title: 'Venue' }} />
              <Stack.Screen name="organizers/[slug]" options={{ title: 'Organizer' }} />
              <Stack.Screen name="booking/[occurrenceId]/select" options={{ title: 'Choose tickets' }} />
              <Stack.Screen name="holds/[holdId]" options={{ title: 'Reservation' }} />
              <Stack.Screen name="auth/sign-in" options={{ title: 'Sign in' }} />
              <Stack.Screen name="auth/register" options={{ title: 'Create account' }} />
              <Stack.Screen name="auth/forgot-password" options={{ title: 'Reset password' }} />
              <Stack.Screen name="auth/reset-password" options={{ title: 'New password' }} />
            </Stack>
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
