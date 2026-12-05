import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { callableMessage, registerSafetyOfficer } from '@/lib/callables';
import { isValidEmail, MIN_PASSWORD } from '@/lib/identity';
import { Alert, Button, Field, Input } from '@/components/ui';
import { ShieldIcon } from '@/components/icons';

/**
 * Creates a safety officer account (email + password) with the setup code.
 * Can be used any number of times: test accounts, the real safety officer, a replacement.
 * Safety officers who are already signed in can also add others from the Users page.
 */
export default function Setup() {
  const { signInWithEmail, user, signOut } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [test, setTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter the full name.');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError('Passwords do not match.');
    if (!code.trim()) return setError('Enter the setup code.');
    setBusy(true);
    setError(null);
    try {
      await registerSafetyOfficer({ name: name.trim(), email: email.trim().toLowerCase(), password, setupCode: code.trim(), test });
      if (user) await signOut();
      await signInWithEmail(email, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(callableMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600">
            <ShieldIcon className="text-amber-300" width={26} height={26} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Create safety officer account</h1>
          <p className="text-sm text-slate-500">Needs the setup code from the person who installed the system.</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Full name">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus />
          </Field>
          <Field label="Email">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Password" hint={`${MIN_PASSWORD}+ characters`}>
              <Input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="new-password" />
            </Field>
            <Field label="Confirm">
              <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} type="password" autoComplete="new-password" />
            </Field>
          </div>
          <Field label="Setup code">
            <Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
          </Field>
          <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm">
            <input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
            <span>
              <span className="font-medium">Test account</span>
              <span className="block text-xs text-slate-500">Marked "Test" in the Users list so it can be switched off before go-live.</span>
            </span>
          </label>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Create account
          </Button>
          <p className="text-center text-xs text-slate-500">
            Already have an account?{' '}
            <Link to="/admin/login" className="font-medium text-slate-700 underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
