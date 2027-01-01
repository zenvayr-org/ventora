import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {router} from 'expo-router';
import {PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors,fonts,radius} from '../../theme/tokens';
export default function General(){const [qty,setQty]=useState(1);
 return(<View style={s.page}><ScreenTitle title='Choose tickets' sub='General admission. Limits come from the server in Step 5.'/>
 <View style={s.stepper}><Pressable accessibilityLabel='Decrease quantity' style={s.stepBtn} onPress={()=>setQty(Math.max(1,qty-1))}><Text style={s.stepText}>−</Text></Pressable>
 <Text style={s.qty}>{qty}</Text>
 <Pressable accessibilityLabel='Increase quantity' style={s.stepBtn} onPress={()=>setQty(Math.min(10,qty+1))}><Text style={s.stepText}>+</Text></Pressable></View>
 <PrimaryButton label='Continue to review' onPress={()=>router.push('/booking/checkout')}/></View>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background,padding:20},
stepper:{flexDirection:'row',alignItems:'center',gap:20,marginVertical:28},
stepBtn:{width:52,height:52,borderRadius:radius.button,backgroundColor:colors.raised,alignItems:'center',justifyContent:'center'},
stepText:{color:colors.text,fontSize:26},qty:{color:colors.text,fontFamily:fonts.heading,fontSize:28,minWidth:40,textAlign:'center'}});
