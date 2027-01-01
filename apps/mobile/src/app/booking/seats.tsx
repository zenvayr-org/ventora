import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {router} from 'expo-router';
import {PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors,fonts} from '../../theme/tokens';
export default function Seats(){const [sel,setSel]=useState<string[]>([]);
 const toggle=(id:string)=>setSel(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
 return(<ScrollView style={s.page} contentContainerStyle={s.content}>
 <ScreenTitle title='Choose seats' sub='Step 5 renders the server seat map. Placeholder rows below.'/>
 {['A','B','C'].map(row=>(<View key={row} style={s.row}><Text style={s.rowLabel}>{row}</Text>
 {[1,2,3,4,5,6].map(n=>{const id=`${row}${n}`;const on=sel.includes(id);
 return(<Pressable key={id} accessibilityLabel={`Seat ${id}`} accessibilityState={{selected:on}} onPress={()=>toggle(id)}
  style={[s.seat,{backgroundColor:on?colors.seatSelected:row==='A'?colors.seatVIP:colors.seatStandard}]}><Text style={s.seatText}>{n}</Text></Pressable>)})}
 </View>))}
 <Text style={s.total}>{sel.length?`Selected: ${sel.join(', ')}`:'No seats selected'}</Text>
 <PrimaryButton label='Continue to checkout' onPress={()=>router.push('/booking/checkout')}/>
 </ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20,gap:14},
row:{flexDirection:'row',alignItems:'center',gap:8},rowLabel:{color:colors.secondary,width:20,fontFamily:fonts.bodySemi},
seat:{width:44,height:44,borderRadius:8,alignItems:'center',justifyContent:'center'},seatText:{color:'#fff',fontFamily:fonts.bodySemi},
total:{color:colors.text,fontFamily:fonts.bodyMedium,marginTop:8}});
