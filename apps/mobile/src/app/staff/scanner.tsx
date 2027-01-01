import {StyleSheet,Text,View} from 'react-native';
import {Card,ScreenTitle} from '../../components/ui';
import {colors,fonts} from '../../theme/tokens';
export default function Scanner(){return(<View style={s.page}>
 <ScreenTitle title='Staff scanner' sub='Authorized staff only. Step 7 adds camera scanning.'/>
 <Card><View style={s.frame}><Text style={s.frameText}>Camera preview</Text></View>
 <Text style={s.m}>Offline scans cannot authorize entry. Admission is confirmed by the server.</Text></Card></View>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background,padding:20,gap:16},
frame:{height:280,borderWidth:2,borderColor:colors.accent,borderRadius:16,alignItems:'center',justifyContent:'center'},
frameText:{color:colors.secondary,fontFamily:fonts.bodyMedium},m:{color:colors.secondary,marginTop:14,lineHeight:21}});
