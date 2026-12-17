import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router';
import { toast } from 'sonner';
import { isAdmin, useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { Button, Field } from '../components/ui';
import { supabase } from '../lib/supabase';

export function Login() {
  const { loading, session } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return null;
  if (isAdmin(session)) return <Navigate to="/" replace />;

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (result.error) {
      setError(
        result.error.code === 'invalid_credentials'
          ? 'Email or password is incorrect.'
          : 'Sign-in did not work. Check your connection and try again.',
      );
    } else if (!isAdmin(result.data.session)) {
      await supabase.auth.signOut({ scope: 'local' });
      setError('This account is for cleaning staff. Use the mobile app, or ask an admin for access.');
    }
    setBusy(false);
  }

  async function sendReset() {
    if (!email.trim()) {
      setError('Enter your email above first, then choose Forgot password.');
      return;
    }
    const result = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${location.origin}/reset-password`,
    });
    if (result.error) toast.error('The email was not sent. Try again in a minute.');
    else toast.success('If this email has an account, a reset link is on its way.');
  }

  return (
    <AuthLayout title="Sign in" text="For admins of the cleaning plan.">
      <form onSubmit={signIn} className="grid gap-4">
        <Field label="Email">
          <input className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-xl bg-bad/12 px-3 py-2.5 text-sm font-medium text-bad">{error}</p>}
        <Button type="submit" variant="primary" busy={busy} className="mt-1 h-12">Sign in</Button>
        <button type="button" onClick={sendReset} className="justify-self-center rounded-md p-1 text-sm font-medium text-accent hover:underline">
          Forgot password
        </button>
      </form>
    </AuthLayout>
  );
}
