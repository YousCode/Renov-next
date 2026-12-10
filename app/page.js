"use client";
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { setUser } from '../redux/reducers/authReducer';
import s from './login.module.css';

const PIN_MIN = 4;
const PIN_MAX = 6;

const ERRORS = {
  EMAIL_OR_PASSWORD_INVALID: 'Email ou mot de passe incorrect.',
  ACCOUNT_DISABLED: 'Ce compte est désactivé. Contactez un administrateur.',
  MFA_CODE_INVALID: 'Code incorrect.',
  MFA_TICKET_EXPIRED: 'Délai dépassé : reconnectez-vous.',
  PIN_FORMAT: 'Le code doit faire de 4 à 6 chiffres.',
  PIN_TOO_SIMPLE: 'Code trop simple (0000, 1234…) : choisissez-en un autre.',
  DB_UNAVAILABLE: 'Service momentanément indisponible, réessayez.',
};

const messageFor = (data) => {
  if (data?.retryInSec) {
    const sec = data.retryInSec;
    const wait = sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec} s`;
    return `Trop d'essais : réessayez dans ${wait}.`;
  }
  return ERRORS[data?.code] || 'Connexion impossible pour le moment.';
};

// Même règle que le serveur, pour prévenir avant l'envoi
const pinTooSimple = (pin) => {
  if (/^(\d)\1+$/.test(pin)) return true;
  const d = pin.split('').map(Number);
  const step = d[1] - d[0];
  return (step === 1 || step === -1) && d.every((x, i) => i === 0 || x - d[i - 1] === step);
};

const Icon = ({ d, w = 1.6 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const ICON_DEL = 'M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6';
const ICON_CHECK = 'M5 12.5l4.5 4.5L19 7.5';

/**
 * Code en points + pavé numérique (clavier et collage acceptés).
 * - length : longueur connue → envoi automatique au dernier chiffre
 * - sinon de min à max chiffres : envoi avec ✓ (ou automatique à max)
 */
function CodePad({ onSubmit, busy, error, resetKey, length, min = PIN_MIN, max = PIN_MAX }) {
  const [code, setCode] = useState('');
  const [hit, setHit] = useState(null);
  // Après une erreur, le parent remonte ce composant (key) : code vidé, points qui secouent
  const [shake, setShake] = useState(() => resetKey > 0);
  const sent = useRef(false);
  const maxLen = length || max;
  const minLen = length || min;

  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(false), 450);
    return () => clearTimeout(t);
  }, [shake]);

  const submit = useCallback((c) => {
    if (sent.current) return;
    sent.current = true;
    onSubmit(c);
  }, [onSubmit]);

  const press = useCallback((k) => {
    if (busy) return;
    setHit(k);
    setTimeout(() => setHit(null), 120);
    setCode((c) => {
      if (k === 'del') return c.slice(0, -1);
      if (k === 'ok') { if (c.length >= minLen) submit(c); return c; }
      if (!/^\d$/.test(k) || c.length >= maxLen) return c;
      const next = c + k;
      if (next.length === maxLen) setTimeout(() => submit(next), 120);
      return next;
    });
    try { navigator.vibrate?.(6); } catch { /* pas de vibration */ }
  }, [busy, submit, minLen, maxLen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
    };
    const onPaste = (e) => {
      const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, maxLen);
      if (!digits || busy) return;
      e.preventDefault();
      setCode(digits);
      if (digits.length === maxLen) submit(digits);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste); };
  }, [press, submit, busy, maxLen]);

  const key = (k) => (
    <button key={k} type="button" className={`${s.key} ${hit === k ? s.hit : ''}`} onClick={() => press(k)} disabled={busy}>
      {k}
    </button>
  );

  // Longueur libre : on montre 4 points au départ, puis un de plus par chiffre tapé
  const dots = length || Math.max(minLen, code.length);

  return (
    <>
      <div
        className={`${s.dots} ${shake ? s.shake : ''} ${busy ? s.busy : ''}`}
        role="img"
        aria-label={`${code.length} chiffre${code.length > 1 ? 's' : ''} saisi${code.length > 1 ? 's' : ''}`}
      >
        {Array.from({ length: dots }, (_, i) => <i key={i} className={i < code.length ? s.on : ''} />)}
      </div>
      <div className={`${s.msg} ${error ? s.err : ''}`} role="status" aria-live="polite">
        {busy ? 'Vérification…' : error}
      </div>
      <div className={s.pad} aria-busy={busy}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(key)}
        <button type="button" className={`${s.key} ${s.fn} ${hit === 'del' ? s.hit : ''}`} onClick={() => press('del')} aria-label="Effacer" disabled={busy}>
          <Icon d={ICON_DEL} />
        </button>
        {key('0')}
        <button type="button" className={`${s.key} ${s.ok}`} onClick={() => press('ok')} aria-label="Valider" disabled={busy || code.length < minLen}>
          <Icon d={ICON_CHECK} w={2} />
        </button>
      </div>
    </>
  );
}

const HomePage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [step, setStep] = useState('login'); // login | create | confirm | code
  const [mfa, setMfa] = useState(null); // { ticket, pinLength? }
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [errorTick, setErrorTick] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const dispatch = useDispatch();

  const user = useSelector((state) => state.Auth.user);

  const goNext = () => {
    const next = new URLSearchParams(window.location.search).get('next');
    // uniquement un chemin interne (pas de redirection vers un autre site)
    router.push(next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
  };

  useEffect(() => {
    if (user) goNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const finish = (data) => {
    const { _id, email, name, language, role } = data.user;
    dispatch(setUser({ _id, email, name, language, role }));
    goNext();
  };

  const fail = (msg) => {
    setError(msg);
    setErrorTick((t) => t + 1);
  };

  const backToLogin = () => {
    setMfa(null);
    setStep('login');
    setFirstPin('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post('/api/auth/signin', { email, password });
      if (data.mfa) {
        setMfa({ ticket: data.ticket, pinLength: data.pinLength });
        setStep(data.mfa === 'setup' ? 'create' : 'code');
        setPassword('');
      } else if (data.ok) {
        finish(data);
      } else {
        setError(messageFor(data));
      }
    } catch (err) {
      setError(messageFor(err?.response?.data));
    } finally {
      setSubmitting(false);
    }
  };

  // Envoi du code (vérification, ou création à la première connexion)
  const sendCode = useCallback(async (code) => {
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post('/api/auth/mfa', { ticket: mfa.ticket, code });
      if (data.ok) finish(data);
    } catch (err) {
      const d = err?.response?.data;
      if (d?.code === 'MFA_TICKET_EXPIRED') {
        backToLogin();
        setError(messageFor(d));
      } else if (d?.code === 'PIN_TOO_SIMPLE' || d?.code === 'PIN_FORMAT') {
        setFirstPin('');
        setStep('create');
        fail(messageFor(d));
      } else {
        fail(messageFor(d));
      }
    } finally {
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mfa]);

  // Première connexion : 1) choisir le code
  const chooseCode = useCallback((code) => {
    if (pinTooSimple(code)) return fail(messageFor({ code: 'PIN_TOO_SIMPLE' }));
    setError('');
    setFirstPin(code);
    setStep('confirm');
  }, []);

  // 2) le retaper
  const confirmCode = useCallback((code) => {
    if (code !== firstPin) {
      setFirstPin('');
      setStep('create');
      return fail('Les deux codes ne correspondent pas : recommencez.');
    }
    sendCode(code);
  }, [firstPin, sendCode]);

  const initial = (email.trim()[0] || '?').toUpperCase();
  const whoChip = (
    <button type="button" className={s.who} onClick={backToLogin} title="Changer de compte">
      <span className={s.av}>{initial}</span>
      <span>{email} · changer</span>
    </button>
  );

  return (
    <div className={s.screen}>
      <main className={s.inner}>
        <div className={s.logo}>
          <img src="/logo.png" alt="" />
        </div>
        <div className={s.word}>RENOV HABITAT</div>
        <div className={s.sub}>Espace équipe</div>

        {step === 'login' && (
          <>
            <h1 className={s.h}>Bon <em>retour</em>.</h1>
            <p className={s.p}>Connectez-vous pour retrouver votre planning et vos clients.</p>
            <form onSubmit={handleSubmit} className={s.form}>
              <div className={s.f}>
                <label htmlFor="email">Email</label>
                <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                  required autoComplete="username" autoCapitalize="off" spellCheck={false} />
              </div>
              <div className={s.f}>
                <label htmlFor="password">Mot de passe</label>
                <div className={s.pw}>
                  <input id="password" type={showPw ? 'text' : 'password'} value={password}
                    onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password"
                    style={{ paddingRight: 84 }} />
                  <button type="button" className={s.eye} onClick={() => setShowPw((v) => !v)}>
                    {showPw ? 'Masquer' : 'Afficher'}
                  </button>
                </div>
              </div>
              <div className={`${s.msg} ${error ? s.err : ''}`} role="alert" style={{ minHeight: error ? 42 : 4 }}>
                {error}
              </div>
              <button type="submit" disabled={submitting} className={`${s.btn} ${s.full}`}>
                {submitting ? 'Connexion…' : 'Se connecter'}
              </button>
            </form>
          </>
        )}

        {step === 'create' && mfa && (
          <>
            {whoChip}
            <h1 className={s.h}>Créez votre <em>code</em>.</h1>
            <p className={s.p}>
              Première connexion administrateur : choisissez un code de 4 à 6 chiffres.
              Il vous sera demandé à chaque connexion, après le mot de passe.
            </p>
            <CodePad key={`c${errorTick}`} onSubmit={chooseCode} busy={submitting} error={error} resetKey={errorTick} />
          </>
        )}

        {step === 'confirm' && mfa && (
          <>
            {whoChip}
            <h1 className={s.h}>Confirmez votre <em>code</em>.</h1>
            <p className={s.p}>Tapez-le une seconde fois.</p>
            <CodePad key={`f${errorTick}`} onSubmit={confirmCode} busy={submitting} error={error} resetKey={0}
              length={firstPin.length} />
            <button type="button" className={s.link} onClick={() => { setFirstPin(''); setError(''); setStep('create'); }}>
              ← Choisir un autre code
            </button>
          </>
        )}

        {step === 'code' && mfa && (
          <>
            {whoChip}
            <h1 className={s.h}>Votre <em>code</em>.</h1>
            <p className={s.p}>Le code administrateur que vous avez choisi.</p>
            <CodePad key={`v${errorTick}`} onSubmit={sendCode} busy={submitting} error={error} resetKey={errorTick}
              length={mfa.pinLength} />
            <p className={s.p} style={{ marginTop: 18, fontSize: 12.5 }}>
              Code oublié ? Un autre administrateur peut le réinitialiser.
            </p>
          </>
        )}

        <p className={s.foot}>© {new Date().getFullYear()} Renov Habitat</p>
      </main>
    </div>
  );
};

export default HomePage;
