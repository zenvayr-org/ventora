import {Image,Pressable,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {router} from 'expo-router';
import {colors,fonts,radius} from '../theme/tokens';
export type EventItem={slug:string;title:string;meta:string;venue:string;price:string;image:ImageSourcePropType};
export function EventCard({event}:{event:EventItem}){
 return(<Pressable accessibilityRole='button' accessibilityLabel={event.title} onPress={()=>router.push(`/event/${event.slug}`)} style={s.card}>
  <Image source={event.image} style={s.img} resizeMode='cover'/>
  <View style={s.body}><Text style={s.title}>{event.title}</Text><Text style={s.meta}>{event.meta}</Text><Text style={s.meta}>{event.venue}</Text><Text style={s.price}>{event.price}</Text></View>
 </Pressable>)}
const s=StyleSheet.create({card:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.card,overflow:'hidden',marginBottom:16},
img:{width:'100%',height:180},body:{padding:16,gap:4},title:{color:colors.text,fontFamily:fonts.heading,fontSize:20},
meta:{color:colors.secondary,fontFamily:fonts.body,fontSize:14},price:{color:colors.accent,fontFamily:fonts.bodySemi,marginTop:6}});
