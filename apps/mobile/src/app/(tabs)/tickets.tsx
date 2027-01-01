import {ScrollView,StyleSheet} from 'react-native';
import {router} from 'expo-router';
import {Card,PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors} from '../../theme/tokens';
import {Text} from 'react-native';
export default function Tickets(){return(<ScrollView style={s.page} contentContainerStyle={s.content}>
 <ScreenTitle title='My tickets' sub='One pass per ticket, with a signed QR.'/>
 <Card><Text style={s.t}>After Hours Live</Text><Text style={s.m}>Rivermere Concert Hall</Text>
 <PrimaryButton label='View ticket' onPress={()=>router.push('/ticket/placeholder')}/></Card></ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20,gap:16},
t:{color:colors.text,fontSize:18,fontWeight:'600'},m:{color:colors.secondary,marginTop:4}});
