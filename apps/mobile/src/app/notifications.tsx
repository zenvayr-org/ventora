import {router} from 'expo-router';
import {StateView} from '../components/ui';
export default function Notifications(){return(<StateView kind='empty' title='No notifications' body='Ticket and event updates will appear here.' action='Explore events' onAction={()=>router.push('/(tabs)')}/>)}
