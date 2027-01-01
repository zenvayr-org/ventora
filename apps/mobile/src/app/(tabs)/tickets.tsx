import { router } from 'expo-router';
import { StateView } from '../../components/ui';

// Honest empty shell until Step 6 (checkout + ticket wallet). No invented passes.
export default function Tickets() {
  return <StateView kind="empty" title="No tickets yet"
    body="Tickets you book will appear here with a signed QR for entry."
    action="Explore events" onAction={() => router.push('/(tabs)')} />;
}
