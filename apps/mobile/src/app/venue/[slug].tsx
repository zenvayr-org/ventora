import {Image,ScrollView,StyleSheet} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {PrimaryButton,ScreenTitle} from '../../components/ui';
import {colors} from '../../theme/tokens';
export default function Venue(){const {slug}=useLocalSearchParams<{slug:string}>();
 return(<ScrollView style={s.page} contentContainerStyle={s.content}>
 <Image source={slug==='grand-city-arena'?require('../../../assets/images/grand-city-arena.jpg'):require('../../../assets/images/aurora-gallery.jpg')} style={s.img}/>
 <ScreenTitle title={slug==='grand-city-arena'?'Grand City Arena':'Aurora Gallery'} sub='Upcoming events at this venue appear here in Step 4.'/>
 <PrimaryButton label='View Aurora Art Week' onPress={()=>router.push('/event/aurora-art-week')}/></ScrollView>);}
const s=StyleSheet.create({page:{flex:1,backgroundColor:colors.background},content:{padding:20},img:{width:'100%',height:240,borderRadius:16,marginBottom:20}});
