import {StyleSheet,View} from 'react-native';
import {router} from 'expo-router';
import {GhostButton,PrimaryButton,ScreenTitle} from '../components/ui';
import {colors} from '../theme/tokens';
export default function Welcome(){return(<View style={s.page}><ScreenTitle title='Welcome to VENTORA' sub='Discover events, book seats, carry your ticket.'/>
 <PrimaryButton label='Explore events' onPress={()=>router.replace('/(tabs)')}/>
 <GhostButton label='Sign in' onPress={()=>router.push('/auth/sign-in')}/></View>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background,padding:24,justifyContent:'center'}});
