'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Logo from '@/components/Logo';

export default function AdminSignIn() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const usernameRef = useRef(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim().toLowerCase(), password }),
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        router.replace('/admin');
        router.refresh();
        return;
      }
      setError(data.error || 'Incorrect username or password.');
      setUsername('');
      setPassword('');
      requestAnimationFrame(() => usernameRef.current?.focus());
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="a-auth">
      <form className="a-auth-card" onSubmit={onSubmit}>
        <Logo />
        <h1>Staff sign in</h1>
        <p className="a-muted">Internal dashboard. Accounts are created by an administrator.</p>
        <label className="a-field">
          <span>Username</span>
          <input className="a-input" id="username" name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={pending} ref={usernameRef} />
        </label>
        <label className="a-field">
          <span>Password</span>
          <input className="a-input" id="password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required readOnly={pending} />
        </label>
        {error && <p className="a-error" role="alert">{error}</p>}
        <button className="a-btn a-btn-primary a-btn-block" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
