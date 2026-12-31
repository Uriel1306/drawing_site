import { MAX_PASSWORD_LENGTH } from '@shira/shared';
import { useRef, useState, type FormEvent } from 'react';
import { ApiRequestError } from '../api';
import { Button } from '../ui/Button';
import { Banner } from '../ui/feedback';
import { TextField } from '../ui/TextField';
import { login } from './api';
import { adminMessage } from './errors';
import { useSession } from './session';

function loginMessage(error: unknown): string {
  if (error instanceof ApiRequestError && (error.code === 'UNAUTHORIZED' || error.code === 'VALIDATION_FAILED')) {
    return 'המייל או הסיסמה לא נכונים.';
  }
  if (error instanceof ApiRequestError && error.code === 'INTERNAL') return 'הכניסה לא זמינה כרגע. נסו שוב מאוחר יותר.';
  return adminMessage(error);
}

export function LoginForm() {
  const { loggedIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState({ email: false, password: false });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const next = { email: !email.trim(), password: !password };
    setInvalid(next);
    if (next.email || next.password) {
      document.getElementById(next.email ? 'login-email' : 'login-password')?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await login({ email, password });
      loggedIn();
    } catch (error) {
      setFailure(loginMessage(error));
      setBusy(false);
      sending.current = false;
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-5">
      <TextField
        id="login-email"
        name="email"
        label="מייל"
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        value={email}
        error={invalid.email ? 'כתבו את כתובת המייל.' : null}
        onChange={(event) => setEmail(event.target.value)}
      />
      <TextField
        id="login-password"
        name="password"
        label="סיסמה"
        type="password"
        autoComplete="current-password"
        maxLength={MAX_PASSWORD_LENGTH}
        dir="ltr"
        value={password}
        error={invalid.password ? 'כתבו את הסיסמה.' : null}
        onChange={(event) => setPassword(event.target.value)}
      />
      {failure ? <Banner>{failure}</Banner> : null}
      <Button type="submit" aria-disabled={busy}>
        {busy ? 'נכנסים…' : 'כניסה'}
      </Button>
    </form>
  );
}
