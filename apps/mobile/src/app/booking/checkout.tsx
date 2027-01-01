import {StyleSheet,View} from 'react-native';
import {router} from 'expo-router';
import {Card,PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors} from '../../theme/tokens';
import {Text} from 'react-native';
export default function Checkout(){return(<View style={s.page}>
 <ScreenTitle title='Checkout' sub='Step 6 connects the server order and payment.'/>
 <Card><Text style={s.t}>Order summary</Text><Text style={s.m}>Totals are confirmed by the server before payment.</Text></Card>
 <PrimaryButton label='Pay' onPress={()=>router.replace('/booking/confirmation')}/></View>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background,padding:20,gap:16},
t:{color:colors.text,fontSize:17,fontWeight:'600'},m:{color:colors.secondary,marginTop:6,lineHeight:21}});
