import {Image,ScrollView,StyleSheet,Text} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {GhostButton,PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors,fonts} from '../../theme/tokens';
export default function EventDetail(){const {slug}=useLocalSearchParams<{slug:string}>();
 const ga=slug==='aurora-art-week';
 return(<ScrollView style={s.page} contentContainerStyle={s.content}>
  <Image source={ga?require('../../../assets/images/aurora-art-week.jpg'):require('../../../assets/images/after-hours-live.jpg')} style={s.img}/>
  <ScreenTitle title={ga?'Aurora Art Week':'After Hours Live'} sub={ga?'Aurora Gallery':'Rivermere Concert Hall'}/>
  <Text style={s.body}>Step 4 loads the live event, dates and prices from the server.</Text>
  <PrimaryButton label={ga?'Choose tickets':'Choose seats'} onPress={()=>router.push(ga?'/booking/general':'/booking/seats')}/>
  <GhostButton label='Save event' onPress={()=>router.push('/(tabs)/saved')}/>
 </ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20},
img:{width:'100%',height:260,borderRadius:16,marginBottom:20},body:{color:colors.secondary,fontFamily:fonts.body,marginTop:12,lineHeight:22}});
