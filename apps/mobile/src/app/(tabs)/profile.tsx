import {Pressable,ScrollView,StyleSheet,Text} from 'react-native';
import {router} from 'expo-router';
import {ScreenTitle} from '../../components/ui';
import {colors,fonts,radius} from '../../theme/tokens';
const rows:[string,()=>void][]=[['Sign in',()=>router.push('/auth/sign-in')],['Notifications',()=>router.push('/notifications')],['Saved events',()=>router.push('/(tabs)/saved')],['Staff mode',()=>router.push('/staff/scanner')]];
export default function Profile(){return(<ScrollView style={s.page} contentContainerStyle={s.content}>
 <ScreenTitle title='Profile' sub='Guest browsing is on. Sign in to book and see tickets.'/>
 {rows.map(([label,fn])=>(<Pressable key={label} accessibilityRole='button' onPress={fn} style={s.row}><Text style={s.rowText}>{label}</Text><Text style={s.chev}>›</Text></Pressable>))}
</ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20,gap:12},
row:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.card,minHeight:56,paddingHorizontal:16,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
rowText:{color:colors.text,fontFamily:fonts.bodyMedium,fontSize:16},chev:{color:colors.secondary,fontSize:22}});
