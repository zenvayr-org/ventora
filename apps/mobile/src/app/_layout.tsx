import {useEffect} from 'react';
import {Stack} from 'expo-router';
import {StatusBar} from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {useFonts,SpaceGrotesk_500Medium,SpaceGrotesk_700Bold} from '@expo-google-fonts/space-grotesk';
import {Inter_400Regular,Inter_500Medium,Inter_600SemiBold} from '@expo-google-fonts/inter';
import {colors} from '../theme/tokens';
SplashScreen.preventAutoHideAsync().catch(()=>{});
export default function RootLayout(){
 const [loaded,error]=useFonts({SpaceGrotesk_500Medium,SpaceGrotesk_700Bold,Inter_400Regular,Inter_500Medium,Inter_600SemiBold});
 useEffect(()=>{if(loaded||error)SplashScreen.hideAsync().catch(()=>{});},[loaded,error]);
 if(!loaded&&!error)return null; // splash stays: no private-content flash
 return(<SafeAreaProvider><StatusBar style='light'/>
  <Stack screenOptions={{headerStyle:{backgroundColor:colors.background},headerTintColor:colors.text,headerTitleStyle:{fontFamily:'SpaceGrotesk_700Bold'},contentStyle:{backgroundColor:colors.background}}}>
   <Stack.Screen name='(tabs)' options={{headerShown:false}}/>
   <Stack.Screen name='welcome' options={{headerShown:false}}/>
   <Stack.Screen name='event/[slug]' options={{title:'Event'}}/>
   <Stack.Screen name='venue/[slug]' options={{title:'Venue'}}/>
   <Stack.Screen name='booking/seats' options={{title:'Choose seats'}}/>
   <Stack.Screen name='booking/general' options={{title:'Choose tickets'}}/>
   <Stack.Screen name='booking/checkout' options={{title:'Checkout'}}/>
   <Stack.Screen name='booking/confirmation' options={{title:'Confirmation',headerBackVisible:false}}/>
   <Stack.Screen name='ticket/[id]' options={{title:'Ticket'}}/>
   <Stack.Screen name='auth/sign-in' options={{title:'Sign in'}}/>
   <Stack.Screen name='notifications' options={{title:'Notifications'}}/>
   <Stack.Screen name='staff/scanner' options={{title:'Staff scanner'}}/>
  </Stack></SafeAreaProvider>);
}

export {ErrorBoundary} from "expo-router";
