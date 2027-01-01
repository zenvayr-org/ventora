import { router } from 'expo-router';
import { StateView } from '../components/ui';
export default function Search() {
  return <StateView kind="empty" title="Search on Explore" body="Use the search field and category chips on Explore."
    action="Go to Explore" onAction={() => router.replace('/(tabs)')} />;
}
