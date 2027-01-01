import {ScrollView,StyleSheet,Text,View,Pressable} from 'react-native';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {EventCard} from '../../components/EventCard';
import {placeholderEvents} from '../../data/placeholder';
import {colors,fonts} from '../../theme/tokens';
export default function Explore(){
 return(<ScrollView style={s.page} contentContainerStyle={s.content}>
  <View style={s.head}><Text style={s.logo}>VENTORA<Text style={{color:colors.primary}}>.</Text></Text>
  <Pressable accessibilityLabel='Notifications' onPress={()=>router.push('/notifications')} style={s.iconBtn}><Ionicons name='notifications-outline' size={24} color={colors.text}/></Pressable></View>
  <Text style={s.h}>Find your next night out</Text>
  <Text style={s.sub}>Browse as a guest. Sign in only when you book.</Text>
  <Pressable onPress={()=>router.push('/venue/aurora-gallery')} style={s.venueLink}><Text style={s.venueText}>Aurora Gallery →</Text></Pressable>
  {placeholderEvents.map(e=><EventCard key={e.slug} event={e}/>)}
 </ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20,paddingBottom:32},
head:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:20},
logo:{color:colors.text,fontFamily:fonts.heading,fontSize:24},iconBtn:{minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center'},
h:{color:colors.text,fontFamily:fonts.heading,fontSize:32,lineHeight:38},sub:{color:colors.secondary,fontFamily:fonts.body,fontSize:15,marginVertical:10},
venueLink:{minHeight:48,justifyContent:'center'},venueText:{color:colors.accent,fontFamily:fonts.bodySemi}});
