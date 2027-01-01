import {router} from 'expo-router';
import {StateView} from '../components/ui';
export default function NotFound(){return(<StateView kind='error' title='Page not found' body='This link does not match a VENTORA screen.' action='Go to Explore' onAction={()=>router.replace('/(tabs)')}/>)}
