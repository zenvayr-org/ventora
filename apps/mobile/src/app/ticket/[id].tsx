import {StyleSheet,Text,View} from 'react-native';
import {Card,ScreenTitle} from '../../components/ui';
import {colors,fonts} from '../../theme/tokens';
export default function Ticket(){return(<View style={s.page}>
 <ScreenTitle title='After Hours Live' sub='Rivermere Concert Hall'/>
 <Card><View style={s.qr}><Text style={s.qrText}>QR</Text></View>
 <Text style={s.caption}>Signed QR — present at entry</Text>
 <Text style={s.m}>Step 6 loads your real ticket QR from the server.</Text></Card></View>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background,padding:20,gap:16},
qr:{width:200,height:200,backgroundColor:'#fff',borderRadius:12,alignSelf:'center',alignItems:'center',justifyContent:'center'},
qrText:{fontFamily:fonts.heading,fontSize:32,color:'#111'},caption:{color:colors.accent,textAlign:'center',marginTop:14,fontFamily:fonts.bodySemi},
m:{color:colors.secondary,textAlign:'center',marginTop:8}});
