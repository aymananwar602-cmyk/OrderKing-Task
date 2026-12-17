import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useSession } from '@/lib/session';

export default function Login() {
  const { signIn, notice } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Sign in" text={notice ?? "See today's rooms and confirm each cleaning with a scan."}>
      <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
      <TextField label="Password" kind="password" value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" onSubmitEditing={submit} error={error} />
      <Button title="Sign in" busy={busy} onPress={submit} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 2 }}>
        <Link href="/forgot-password"><Text variant="label" color="accent">Forgot password</Text></Link>
        <Link href="/register"><Text variant="label" color="accent">Create account</Text></Link>
      </View>
    </AuthScreen>
  );
}
