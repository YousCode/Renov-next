"use client";
import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { Bodoni_Moda, Jost } from 'next/font/google';
import { setUser } from '../redux/reducers/authReducer';
import s from './login.module.css';

// Polices des autres CRM, servies par le site lui-même (aucun appel externe)
const display = Bodoni_Moda({ subsets: ['latin'], weight: ['400'], style: ['normal', 'italic'], variable: '--f-display' });
const ui = Jost({ subsets: ['latin'], weight: ['300', '400', '500'], variable: '--f-ui' });

const CODE_LEN = 6;

const ERRORS = {
  EMAIL_OR_PASSWORD_INVALID: 'Email ou mot de passe incorrect.',
  ACCOUNT_DISABLED: 'Ce compte est désactivé. Contactez un administrateur.',
  MFA_CODE_INVALID: 'Code incorrect. Réessayez avec le code affiché maintenant.',
  MFA_TICKET_EXPIRED: 'Délai dépassé : reconnectez-vous.',
  DB_UNAVAILABLE: 'Service momentanément indisponible, réessayez.',
};

const messageFor = (data) => {
  const code = data?.code;
  if (data?.retryInSec) {
    const sec = data.retryInSec;
    const wait = sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec} s`;
    return `Trop d'essais : réessayez dans ${wait}.`;
  }
  return ERRORS[code] || 'Connexion impossible pour le moment.';
};

const Icon = ({ d, w = 1.6 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const ICON_DEL = 'M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6';
const ICON_CHECK = 'M5 12.5l4.5 4.5L19 7.5';

/** Code à 6 chiffres : points + pavé numérique (clavier et collage acceptés). */
function CodePad({ onSubmit, busy, error, resetKey }) {
  const [code, setCode] = useState('');
  const [hit, setHit] = useState(null);
  // Après une erreur, le parent remonte ce composant (key) : code vidé, points qui secouent
  const [shake, setShake] = useState(() => resetKey > 0);
  const sent = useRef(false);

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
      if (k === 'ok') { if (c.length === CODE_LEN) submit(c); return c; }
      if (!/^\d$/.test(k) || c.length >= CODE_LEN) return c;
      const next = c + k;
      if (next.length === CODE_LEN) setTimeout(() => submit(next), 120);
      return next;
    });
    try { navigator.vibrate?.(6); } catch { /* pas de vibration */ }
  }, [busy, submit]);

  // Clavier physique + collage d'un code « 123 456 »
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
    };
    const onPaste = (e) => {
      const digits = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, CODE_LEN);
      if (!digits || busy) return;
      e.preventDefault();
      setCode(digits);
      if (digits.length === CODE_LEN) submit(digits);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('paste', onPaste); };
  }, [press, submit, busy]);

  const key = (k) => (
    <button key={k} type="button" className={`${s.key} ${hit === k ? s.hit : ''}`} onClick={() => press(k)} disabled={busy}>
      {k}
    </button>
  );

  return (
    <>
      <div
        className={`${s.dots} ${shake ? s.shake : ''} ${busy ? s.busy : ''}`}
        role="img"
        aria-label={`${code.length} chiffre${code.length > 1 ? 's' : ''} saisi${code.length > 1 ? 's' : ''} sur ${CODE_LEN}`}
      >
        {Array.from({ length: CODE_LEN }, (_, i) => <i key={i} className={i < code.length ? s.on : ''} />)}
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
        <button type="button" className={`${s.key} ${s.ok}`} onClick={() => press('ok')} aria-label="Valider" disabled={busy || code.length < CODE_LEN}>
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
  const [step, setStep] = useState('login'); // login | setup | code
  const [mfa, setMfa] = useState(null); // { mode: 'setup'|'verify', ticket, qr?, secret? }
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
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

  const backToLogin = () => {
    setMfa(null);
    setStep('login');
    setError('');
    setShowKey(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post('/api/auth/signin', { email, password });
      if (data.mfa) {
        setMfa({ mode: data.mfa, ticket: data.ticket, qr: data.qr, secret: data.secret });
        setStep(data.mfa === 'setup' ? 'setup' : 'code');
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

  const handleCode = useCallback(async (code) => {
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
      } else {
        setError(messageFor(d));
        setErrorTick((t) => t + 1);
      }
    } finally {
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mfa]);

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(mfa.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* copie impossible : la clé reste lisible */ }
  };

  const initial = (email.trim()[0] || '?').toUpperCase();
  const whoChip = (
    <button type="button" className={s.who} onClick={backToLogin} title="Changer de compte">
      <span className={s.av}>{initial}</span>
      <span>{email} · changer</span>
    </button>
  );

  return (
    <div className={`${s.screen} ${display.variable} ${ui.variable}`}>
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
            <form onSubmit={handleSubmit} className={s.form} noValidate={false}>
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

        {step === 'setup' && mfa && (
          <>
            {whoChip}
            <h1 className={s.h}>Première <em>connexion</em>.</h1>
            <p className={s.p}>Pour protéger les données clients, les administrateurs confirment chaque connexion avec leur téléphone.</p>
            <div className={s.steps}>
              <div className={s.step}>
                <span className={s.n}>1</span>
                <div>
                  <b>Installez une application d&apos;authentification</b>
                  <small>Google Authenticator, Authy ou 1Password, sur votre téléphone.</small>
                </div>
              </div>
              <div className={s.step}>
                <span className={s.n}>2</span>
                <div>
                  <b>Scannez ce QR code avec l&apos;application</b>
                  {mfa.qr && <img src={mfa.qr} alt="QR code à scanner" className={s.qr} />}
                  {mfa.secret && (
                    showKey ? (
                      <div className={s.keyBox}>
                        <code>{mfa.secret.match(/.{1,4}/g).join(' ')}</code>
                        <button type="button" className={s.mini} onClick={copyKey}>{copied ? 'Copiée ✓' : 'Copier'}</button>
                        <small>À coller dans l&apos;application, pas ici.</small>
                      </div>
                    ) : (
                      <button type="button" className={s.textLink} onClick={() => setShowKey(true)}>
                        Impossible de scanner ? Afficher la clé
                      </button>
                    )
                  )}
                </div>
              </div>
              <div className={s.step}>
                <span className={s.n}>3</span>
                <div>
                  <b>Saisissez le code à 6 chiffres</b>
                  <small>L&apos;application affiche un nouveau code toutes les 30 secondes.</small>
                </div>
              </div>
            </div>
            <button type="button" className={`${s.btn} ${s.full}`} onClick={() => { setError(''); setStep('code'); }}>
              J&apos;ai scanné, saisir le code
            </button>
          </>
        )}

        {step === 'code' && mfa && (
          <>
            {whoChip}
            {mfa.mode === 'setup' ? (
              <>
                <h1 className={s.h}>Dernière <em>étape</em>.</h1>
                <p className={s.p}>Tapez le code à 6 chiffres affiché dans l&apos;application.</p>
              </>
            ) : (
              <>
                <h1 className={s.h}>Votre <em>code</em>.</h1>
                <p className={s.p}>Les 6 chiffres affichés dans votre application d&apos;authentification.</p>
              </>
            )}
            <CodePad key={errorTick} onSubmit={handleCode} busy={submitting} error={error} resetKey={errorTick} />
            {mfa.mode === 'setup' ? (
              <button type="button" className={s.link} onClick={() => { setError(''); setStep('setup'); }}>
                ← Revoir le QR code
              </button>
            ) : (
              <p className={s.p} style={{ marginTop: 18, fontSize: 12.5 }}>
                Téléphone perdu ? Un autre administrateur peut réinitialiser votre double authentification.
              </p>
            )}
          </>
        )}

        <p className={s.foot}>© {new Date().getFullYear()} Renov Habitat</p>
      </main>
    </div>
  );
};

export default HomePage;
