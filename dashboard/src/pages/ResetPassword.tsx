import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { Button, buttonClass, Field } from '../components/ui';
import { supabase } from '../lib/supabase';

/** Opens from the reset email, for staff and admins. The link itself signs the person in. */
export function ResetPassword() {
  const { loading, session } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  if (loading) return null;

  if (saved) {
    return (
      <AuthLayout title="Password changed" text="Use the new password in the mobile app or on this dashboard.">
        <Link to="/login" className={buttonClass('primary')}>Go to sign in</Link>
      </AuthLayout>
    );
  }
  if (!session) {
    return (
      <AuthLayout title="This link has expired" text="Reset links work once and for one hour. Choose Forgot password again to get a new one.">
        <Link to="/login" className={buttonClass('primary')}>Go to sign in</Link>
      </AuthLayout>
    );
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await supabase.auth.updateUser({ password });
    if (result.error) {
      setError(result.error.message);
    } else {
      setSaved(true);
      await supabase.auth.signOut();
    }
    setBusy(false);
  }

  return (
    <AuthLayout title="Choose a new password" text={session.user.email ?? ''}>
      <form onSubmit={save} className="grid gap-4">
        <Field label="New password" hint="At least 8 characters">
          <input className="field" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-xl bg-bad/12 px-3 py-2.5 text-sm font-medium text-bad">{error}</p>}
        <Button type="submit" variant="primary" busy={busy} className="h-12">Save password</Button>
      </form>
    </AuthLayout>
  );
}
