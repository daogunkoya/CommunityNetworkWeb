import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { accountRecovery } from '@/services/accountRecovery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function AccountRecovery() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const reset = pathname === '/reset-password';
  const verify = pathname === '/verify-email';
  const resend = pathname === '/resend-verification';
  const [email, setEmail] = useState(params.get('email') || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const title = verify ? 'Verify your email' : resend ? 'Resend verification email' : reset ? 'Choose a new password' : 'Reset your password';

  const showError = (failure: unknown) => setError(axios.isAxiosError(failure)
    ? failure.response?.data?.message || 'Unable to complete your request. Please try again.'
    : 'Unable to complete your request. Please try again.');

  useEffect(() => {
    if (!verify) return;
    const id = params.get('id');
    const token = params.get('token');
    if (!id || !token) { setError('This verification link is incomplete. Request a new link below.'); return; }
    setBusy(true);
    accountRecovery.verify(id, token).then(() => setMessage('Your email is verified. You can now sign in.'))
      .catch(showError).finally(() => setBusy(false));
  }, [verify, params]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const response = reset
        ? await accountRecovery.reset(email, params.get('token') || '', password, confirmation, revokeOthers)
        : resend ? await accountRecovery.resendVerification(email) : await accountRecovery.requestReset(email);
      setMessage(response.data.message);
      setPassword(''); setConfirmation('');
    } catch (failure) { showError(failure); }
    finally { setBusy(false); }
  };

  return <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
    <section className="w-full max-w-md rounded-xl border bg-white p-6 space-y-5">
      <h1 className="text-2xl font-bold">{title}</h1>
      {busy && <p role="status">Please wait…</p>}
      {message && <p role="status" className="text-green-800">{message}</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!verify && <form onSubmit={submit} className="space-y-4">
        <Label htmlFor="recovery-email">Email</Label>
        <Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
        {reset && <>
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
          <Label htmlFor="confirm-password">Confirm password</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={e => setConfirmation(e.target.value)} />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={revokeOthers} onChange={e => setRevokeOthers(e.target.checked)} />
            <span>Sign out of all other devices after this password change</span>
          </label>
        </>}
        <Button type="submit" disabled={busy} className="w-full">{reset ? 'Update password' : 'Send email'}</Button>
      </form>}
      {verify && <Link className="block underline" to="/resend-verification">Request a new verification email</Link>}
      <Link className="block underline" to="/signin">Back to sign in</Link>
    </section>
  </main>;
}
