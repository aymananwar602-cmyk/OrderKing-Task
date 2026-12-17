import { Link } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { request } from '@/lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await request('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setSent(true);
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  }

  return (
    <AuthScreen
      title={sent ? 'Check your email' : 'Reset password'}
      text={sent ? `If ${email.trim()} has an account, a reset link is on its way.` : 'We will email you a link to choose a new one.'}
    >
      {!sent && (
        <>
          <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" onSubmitEditing={submit} error={error} />
          <Button title="Send reset link" busy={busy} disabled={!email.trim()} onPress={submit} />
        </>
      )}
      <Link href="/login" replace><Text variant="label" color="accent">Back to sign in</Text></Link>
    </AuthScreen>
  );
}
