import {Tabs} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors,fonts} from '../../theme/tokens';
export default function TabsLayout(){
 const insets=useSafeAreaInsets();
 return(<Tabs screenOptions={{headerStyle:{backgroundColor:colors.background},headerTintColor:colors.text,headerTitleStyle:{fontFamily:fonts.heading},
  tabBarStyle:{backgroundColor:colors.surface,borderTopColor:colors.border,height:60+insets.bottom,paddingBottom:insets.bottom},
  tabBarActiveTintColor:colors.accent,tabBarInactiveTintColor:colors.secondary,tabBarLabelStyle:{fontFamily:fonts.bodyMedium,fontSize:12}}}>
  <Tabs.Screen name='index' options={{title:'Explore',tabBarIcon:({color,size})=><Ionicons name='compass-outline' color={typeof color==="string"?color:colors.secondary} size={size}/>}}/>
  <Tabs.Screen name='saved' options={{title:'Saved',tabBarIcon:({color,size})=><Ionicons name='heart-outline' color={typeof color==="string"?color:colors.secondary} size={size}/>}}/>
  <Tabs.Screen name='tickets' options={{title:'Tickets',tabBarIcon:({color,size})=><Ionicons name='ticket-outline' color={typeof color==="string"?color:colors.secondary} size={size}/>}}/>
  <Tabs.Screen name='profile' options={{title:'Profile',tabBarIcon:({color,size})=><Ionicons name='person-outline' color={typeof color==="string"?color:colors.secondary} size={size}/>}}/>
 </Tabs>);}
