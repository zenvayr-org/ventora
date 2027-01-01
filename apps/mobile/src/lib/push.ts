import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

// Remote push needs a development/production build + EAS project id.
// In Expo Go (SDK 53+) remote push is unavailable on Android; we detect
// and report honestly instead of claiming delivery.
export type PushState =
  | { state: 'unavailable'; reason: string }
  | { state: 'denied' }
  | { state: 'registered'; token: string };

export async function registerForPush(): Promise<PushState> {
  if (Platform.OS === 'web') return { state: 'unavailable', reason: 'Push is not available on web.' };
  if (!Device.isDevice)
    return { state: 'unavailable', reason: 'Push needs a physical phone, not an emulator.' };
  if (Constants.appOwnership === 'expo')
    return { state: 'unavailable',
      reason: 'Remote push does not work in Expo Go. It activates in the installed app build.' };
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId)
    return { state: 'unavailable', reason: 'Push is not configured yet (no EAS project).' };
  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return { state: 'denied' };
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('default', {
      name: 'VENTORA', importance: Notifications.AndroidImportance.DEFAULT });
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  return { state: 'registered', token };
}
