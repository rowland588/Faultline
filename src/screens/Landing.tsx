import { PRODUCT } from '../lib/product';
import { useState } from 'react';
import { nav } from '../state/useRoute';
import { signIn, signUp } from '../cloud/session';
import { InstallPanel } from '../ui/InstallPanel';
import { LunaGlobe } from '../colleague/LunaGlobe';

export function Landing() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  const submit = async () => {
    if (busy || !email.trim() || !pw) return;
    setErr(''); setOk(''); setBusy(true);
    try {
      if (mode === 'in') { await signIn(email, pw); nav('/'); } // land on YOUR work, never inside a stale route
      else {
        const { needsConfirm } = await signUp(email, pw);
        if (needsConfirm) setOk('Account created — check your email to confirm, then sign in.');
      }
    } catch (e) {
      const said = e instanceof Error ? e.message : '';
      /* The browser's own words for no signal — "Failed to fetch", "Load
         failed" — mean nothing to somebody at a door; say what happened. */
      setErr(/failed to fetch|load failed|networkerror|network request failed/i.test(said)
        ? `${PRODUCT.name} could not be reached — check the signal and try again.`
        : said || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="door">
      <header className="door-top">
        <span className="door-maker">Opex Elevate</span>
        <a className="door-how" href="/how-it-works.html">How it works</a>
      </header>

      <main className="door-main">
        <section className="door-hero">
          <div className="door-presence">
            <LunaGlobe className="door-globe is-alive" size="stage" />
          </div>
          <h1 className="door-intro">Luna is an intelligent system for manufacturing.</h1>
          <p className="door-lede">Explore your dashboards with Luna, or take her on a walk around the factory. Ask about the figures, record what you find and follow up on the work.</p>
        </section>

        <form className="door-card" onSubmit={e => { e.preventDefault(); void submit(); }}>
          <h2 className="door-card-h">{mode === 'in' ? 'Welcome back' : 'Create your account'}</h2>
          <label className="door-f">
            <span>Email</span>
            <input type="email" inputMode="email"
              autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
              value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label className="door-f">
            <span>Password</span>
            <input type="password"
              autoComplete="new-password" /* stops the browser pre-filling a saved password on this shared-safe form */
              value={pw} onChange={e => setPw(e.target.value)} />
          </label>

          {err && <p className="door-msg is-err" role="alert">{err}</p>}
          {ok && <p className="door-msg is-ok" role="status">{ok}</p>}

          <button type="submit" className="door-go" disabled={busy || !email.trim() || !pw}>
            {busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}
          </button>

          <button type="button" className="door-link"
            onClick={() => { setMode(m => (m === 'in' ? 'up' : 'in')); setErr(''); setOk(''); }}>
            {mode === 'in' ? 'Been invited? Create your account' : 'Already have an account? Sign in'}
          </button>
          <InstallPanel landing />
        </form>

      </main>


    </div>
  );
}
