import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from './api.js';
import { ErrorText, Field, Logo, Rosette } from './ui.jsx';

export default function Auth({ onSignIn }) {
  const invited = useLocation().pathname.startsWith('/join/');
  const [isNew, setIsNew] = useState(invited);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { user } = await api('POST', isNew ? '/auth/register' : '/auth/login', form);
      onSignIn(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function tryDemo() {
    setBusy(true);
    setError('');
    try {
      const { user } = await api('POST', '/auth/demo');
      onSignIn(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const action = isNew ? 'Create account' : 'Sign in';
  return (
    <main className="auth">
      <section className="auth-story">
        <Rosette detailed />
        <Logo />
        <div>
          <h1>Four friends, one trip, no awkward money talk.</h1>
          <p>
            Write down who paid for what. Hisaab works out each person’s share and the few
            payments that clear everything.
          </p>
        </div>
      </section>
      <section className="auth-form">
        <form onSubmit={submit}>
          <h2>{invited ? 'You’re invited to a group' : action}</h2>
          {invited && <p className="muted">{isNew ? 'Create an account' : 'Sign in'} to see it.</p>}
          {isNew && (
            <Field label="Your name">
              <input name="name" autoComplete="name" maxLength={40} required />
            </Field>
          )}
          <Field label="Email">
            <input name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={isNew ? 'Password (at least 8 characters)' : 'Password'}>
            <input
              name="password"
              type="password"
              autoComplete={isNew ? 'new-password' : 'current-password'}
              minLength={isNew ? 8 : undefined}
              required
            />
          </Field>
          <ErrorText>{error}</ErrorText>
          <button className="button primary" disabled={busy}>{action}</button>
          <p className="muted">
            {isNew ? 'Already have an account?' : 'New to Hisaab?'}{' '}
            <button type="button" className="text-button" onClick={() => { setIsNew(!isNew); setError(''); }}>
              {isNew ? 'Sign in' : 'Create account'}
            </button>
          </p>
          {!invited && (
            <div className="try-demo">
              <button type="button" className="button" disabled={busy} onClick={tryDemo}>Try the demo</button>
              <p className="muted">Opens a sample trip, no account needed. It is deleted after a day.</p>
            </div>
          )}
        </form>
      </section>
    </main>
  );
}
