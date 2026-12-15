'use client';

import { useCallback, useEffect, useState } from 'react';
import MockupStudio from '@/components/studio/MockupStudio';
import { WhatsAppIcon } from '@/components/icons';
import { waLink } from '@/data/site';

// the session key (not the access code) is what this device remembers
const STORAGE_KEY = 'dn-studio-session';

const readSaved = () => { try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; } };
const save = (token) => { try { token ? localStorage.setItem(STORAGE_KEY, token) : localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ } };

/** Exchanges an access code for a session key through the website server. */
async function signIn(code) {
  const res = await fetch('/api/studio/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await res.json().catch(() => ({}));
  if (data.ok && data.token) return data.token;
  if (data.reason === 'limited') {
    const mins = Math.max(1, Math.ceil((data.retryAfterMs || 60000) / 60000));
    throw new Error(`Too many tries. Please wait ${mins} min and try again.`);
  }
  if (data.reason === 'invalid') throw new Error('That access code is not recognised or has expired.');
  throw new Error(data.error || 'Something went wrong. Please try again.');
}

export default function StudioPage() {
  const [token, setToken] = useState(null); // null until the saved session has been read
  const [sessionData, setSessionData] = useState(undefined);
  const [entry, setEntry] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const loadSession = useCallback(async (t) => {
    if (!t) { setSessionData({ pass: null, mockups: [] }); return; }
    try {
      const res = await fetch('/api/studio/session', { headers: { 'x-studio-token': t } });
      const data = await res.json();
      if (data.pass === null) {
        save('');
        setToken('');
      }
      setSessionData(data);
    } catch {
      setSessionData({ pass: null, mockups: [] });
    }
  }, []);

  const start = async (code) => {
    setBusy(true); setError(null);
    try { const t = await signIn(code); save(t); setToken(t); setEntry(''); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  // a ?code=XXXX link signs straight in; otherwise reuse this device's session
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('code');
    if (fromUrl) window.history.replaceState(null, '', window.location.pathname);
    setToken(readSaved()); // eslint-disable-line react-hooks/set-state-in-effect -- reads browser-only storage once
    if (fromUrl) start(fromUrl);
  }, []);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch('/api/studio/session', { headers: { 'x-studio-token': token } })
      .then((res) => res.json())
      .then((data) => {
        if (!alive) return;
        if (data.pass === null) { save(''); setToken(''); }
        setSessionData(data);
      })
      .catch(() => { if (alive) setSessionData({ pass: null, mockups: [] }); });
    return () => { alive = false; };
  }, [token]);

  const pass = token ? sessionData?.pass : null;

  const signOut = () => {
    if (token) fetch('/api/studio/session', { method: 'DELETE', headers: { 'x-studio-token': token } }).catch(() => {});
    save(''); setToken(''); setSessionData({ pass: null, mockups: [] }); setEntry(''); setError(null);
  };
  const onSubmit = (e) => { e.preventDefault(); if (entry.trim()) start(entry.trim()); };

  const signedIn = token && pass;
  const checking = busy || (token && pass === undefined);

  return (
    <div className="studio page-pad">
      <div className="container">
        {signedIn ? (
          <>
            <header className="cat-head st-head" style={{ '--c': '#7B3FE4' }}>
              <span className="eyebrow">Mockup Studio</span>
              <h1 className="display xl">See your logo<br />on the product</h1>
              <p className="muted">Drop a product and your logo or text, choose the look, and generate a realistic print mockup.</p>
            </header>
            <div className="st-who">
              <span>Signed in as <b>{pass.label}</b></span>
              <button className="a-btn a-btn-sm" onClick={signOut}>Sign out</button>
            </div>
            <MockupStudio token={token} pass={pass} gallery={sessionData?.mockups ?? []} onRefresh={() => loadSession(token)} />
          </>
        ) : (
          <form className="a-card st-gate" onSubmit={onSubmit}>
            <span className="st-gate-ic" aria-hidden="true">✦</span>
            <h1>Mockup Studio</h1>
            <p className="a-muted">Enter the access code you received from Dar Al Najah to start creating mockups.</p>
            <label className="a-field">
              <span>Access code</span>
              <input className="a-input st-code" value={entry} onChange={(e) => setEntry(e.target.value)} placeholder="XXXX-XXXX-XX" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} required />
            </label>
            {error && <p className="a-error" role="alert">{error}</p>}
            <button className="a-btn a-btn-primary a-btn-block" disabled={checking || token === null}>{checking ? 'Checking…' : 'Enter studio'}</button>
            <a className="st-ask" href={waLink('Hi Dar Al Najah! I would like access to the Mockup Studio.')} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon size={16} /> No code? Ask us on WhatsApp
            </a>
          </form>
        )}
      </div>
    </div>
  );
}
