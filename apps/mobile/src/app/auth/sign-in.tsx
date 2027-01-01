import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AuthShell, Field, LinkText } from '../../components/AuthForm';
import { useSession } from '../../features/session';
import { friendlyError } from '../../lib/api';

const ALLOWED_NEXT = /^\/((tabs)|events\/[a-z0-9-]+|venues\/[a-z0-9-]+|booking\/[0-9a-f-]+\/select)$/;
export default function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { signIn } = useSession();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!email.includes('@')) { setErr('Enter a valid email address'); return; }
    if (!password) { setErr('Password is required'); return; }
    setBusy(true); setErr('');
    try {
      await signIn(email, password);
      if (next && ALLOWED_NEXT.test(next)) router.replace(next as never);
      else router.replace('/(tabs)');
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Sign in" sub="Continue where you left off." actionLabel="Sign in and continue"
      onAction={submit} busy={busy}
      footer={<>
        <LinkText label="Forgot password?" onPress={() => router.push('/auth/forgot-password')} />
        <LinkText label="Create account" onPress={() => router.push('/auth/register')} />
        <LinkText label="Continue as guest" onPress={() => router.replace('/(tabs)')} />
      </>}>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secure autoComplete="password" error={err} />
    </AuthShell>
  );
}
