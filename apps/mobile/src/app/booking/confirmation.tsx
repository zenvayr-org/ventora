import {router} from 'expo-router';
import {StateView} from '../../components/ui';
export default function Confirmation(){return(<StateView kind='empty' title='Booking confirmed' body='Your tickets are in the Tickets tab.' action='View tickets' onAction={()=>router.replace('/(tabs)/tickets')}/>)}
