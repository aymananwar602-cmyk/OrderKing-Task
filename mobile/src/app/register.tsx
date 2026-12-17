import { Link } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useSession } from '@/lib/session';

export default function Register() {
  const { register } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const problems = {
    name: name.trim() ? null : 'Enter your name',
    email: /^\S+@\S+\.\S+$/.test(email.trim()) ? null : 'Enter a valid email address',
    password: password.length >= 8 ? null : 'Use at least 8 characters',
  };

  async function submit() {
    setTried(true);
    if (Object.values(problems).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      const signedIn = await register(name.trim(), email.trim(), password);
      if (!signedIn) setNeedsConfirmation(true);
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  }

  if (needsConfirmation) {
    return (
      <AuthScreen title="Check your email" text={`Open the link we sent to ${email.trim()}, then sign in.`}>
        <Link href="/login" replace><Text variant="label" color="accent">Back to sign in</Text></Link>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen long title="Create account" text="Your admin can assign rooms to you once you have registered.">
      <TextField label="Name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} error={tried ? problems.name : null} />
      <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" error={tried ? problems.email : null} />
      <TextField label="Password" kind="password" value={password} onChangeText={setPassword} autoComplete="new-password" maxLength={72} onSubmitEditing={submit} error={(tried && problems.password) || error} />
      <Button title="Create account" busy={busy} onPress={submit} />
      <Link href="/login" replace><Text variant="label" color="accent">I already have an account</Text></Link>
    </AuthScreen>
  );
}
