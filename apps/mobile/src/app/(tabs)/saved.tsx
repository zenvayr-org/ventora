import {router} from 'expo-router';
import {StateView} from '../../components/ui';
export default function Saved(){return(<StateView kind='empty' title='Nothing saved yet' body='Save an event and it will appear here.' action='Explore events' onAction={()=>router.push('/(tabs)')}/>)}
