import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AuthShell, Field } from '../../components/AuthForm';
import { api, friendlyError } from '../../lib/api';

export default function Reset() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!token) { setErr('This reset link is missing its token. Request a new one.'); return; }
    if (password.length < 12) { setErr('Password must be at least 12 characters'); return; }
    setBusy(true);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      router.replace('/auth/sign-in');
    } catch (e) { setErr(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="New password" sub="Choose a new password for your account."
      actionLabel="Update password" onAction={submit} busy={busy}>
      <Field label="New password (12+ characters)" value={password} onChangeText={setPassword}
        secure autoComplete="new-password" error={err} />
    </AuthShell>
  );
}
