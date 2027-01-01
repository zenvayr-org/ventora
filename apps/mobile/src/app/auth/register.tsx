import { useState } from 'react';
import { router } from 'expo-router';
import { AuthShell, Field, LinkText } from '../../components/AuthForm';
import { useSession } from '../../features/session';
import { friendlyError } from '../../lib/api';

export default function Register() {
  const { register, signIn } = useSession();
  const [name, setName] = useState(''); const [email, setEmail] = useState('');
  const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim()) { setErr('Enter your name'); return; }
    if (!email.includes('@')) { setErr('Enter a valid email address'); return; }
    if (password.length < 12) { setErr('Password must be at least 12 characters'); return; }
    if (password !== confirm) { setErr('Passwords do not match'); return; }
    setBusy(true); setErr('');
    try {
      const r = await register(name, email, password);
      if (r.auto_verified) { await signIn(email, password); router.replace('/(tabs)'); }
      else router.replace({ pathname: '/auth/sign-in' });
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Create account" sub="Book seats, save events and carry your tickets."
      actionLabel="Create account" onAction={submit} busy={busy}
      footer={<LinkText label="Already have an account? Sign in" onPress={() => router.push('/auth/sign-in')} />}>
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
      <Field label="Password (12+ characters)" value={password} onChangeText={setPassword} secure autoComplete="new-password" />
      <Field label="Confirm password" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" error={err} />
    </AuthShell>
  );
}
