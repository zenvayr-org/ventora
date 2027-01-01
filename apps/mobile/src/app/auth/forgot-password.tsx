import { useState } from 'react';
import { Text } from 'react-native';
import { router } from 'expo-router';
import { AuthShell, Field, LinkText } from '../../components/AuthForm';
import { api } from '../../lib/api';
import { colors, fonts } from '../../theme/tokens';

export default function Forgot() {
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } }); } catch { /* neutral */ }
    setSent(true); setBusy(false);
  };
  return (
    <AuthShell title="Reset password" sub="We will email reset instructions if an account exists."
      actionLabel="Send reset instructions" onAction={submit} busy={busy}
      footer={<LinkText label="Back to sign in" onPress={() => router.push('/auth/sign-in')} />}>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      {sent ? <Text style={{ color: colors.accent, fontFamily: fonts.body, marginTop: 14 }}>
        If an account exists for that email, reset instructions are on the way.</Text> : null}
    </AuthShell>
  );
}
