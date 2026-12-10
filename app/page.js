"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { setUser } from '../redux/reducers/authReducer';

const ERRORS = {
  EMAIL_OR_PASSWORD_INVALID: 'Email ou mot de passe incorrect',
  ACCOUNT_DISABLED: 'Ce compte est désactivé. Contactez un administrateur.',
  MFA_CODE_INVALID: 'Code incorrect',
  MFA_TICKET_EXPIRED: 'Délai dépassé, reconnectez-vous',
  DB_UNAVAILABLE: 'Service momentanément indisponible, réessayez',
};

const messageFor = (data) => {
  const code = data?.code;
  if (data?.retryInSec) {
    const s = data.retryInSec;
    const wait = s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;
    return `${code === 'MFA_CODE_INVALID' ? 'Code incorrect. ' : code === 'EMAIL_OR_PASSWORD_INVALID' ? 'Identifiants incorrects. ' : ''}Trop d'essais : réessayez dans ${wait}.`;
  }
  return ERRORS[code] || 'Connexion impossible';
};

const inputClass = "mb-4 p-3 text-black rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-shadow";

const HomePage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mfa, setMfa] = useState(null); // { mode: 'setup'|'verify', ticket, qr?, secret? }
  const [error, setError] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post('/api/auth/signin', { email, password });
      if (data.mfa) {
        setMfa({ mode: data.mfa, ticket: data.ticket, qr: data.qr, secret: data.secret });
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

  const handleCode = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data } = await axios.post('/api/auth/mfa', { ticket: mfa.ticket, code });
      if (data.ok) finish(data);
    } catch (err) {
      const d = err?.response?.data;
      setError(messageFor(d));
      setCode('');
      if (d?.code === 'MFA_TICKET_EXPIRED') setMfa(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex items-center justify-center min-h-screen">
      <div className="absolute inset-0 bg-overlay opacity-50"></div>
      <div className="relative z-10 flex flex-col items-center w-full max-w-sm px-4">
        <img src="/logo.png" alt="Renov Habitat" className="h-16 mb-4 drop-shadow-lg" />
        <h1 className="text-white mb-6 text-3xl font-semibold tracking-wide drop-shadow">
          {mfa ? 'Double authentification' : 'Connexion'}
        </h1>

        {!mfa ? (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col w-full bg-black bg-opacity-80 p-8 rounded-2xl shadow-2xl backdrop-blur-sm"
          >
            <label htmlFor="email" className="mb-1 text-xs uppercase tracking-widest text-gray-300">Email</label>
            <input id="email" type="email" placeholder="vous@exemple.fr" value={email}
              onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className={inputClass} />

            <label htmlFor="password" className="mb-1 text-xs uppercase tracking-widest text-gray-300">Mot de passe</label>
            <input id="password" type="password" placeholder="••••••••" value={password}
              onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" className={inputClass} />

            {error && (
              <p role="alert" className="mb-4 px-3 py-2 text-sm text-red-200 bg-red-900/50 border border-red-500/40 rounded-lg text-center">{error}</p>
            )}

            <button type="submit" disabled={submitting}
              className="p-3 bg-blue-500 hover:bg-blue-600 active:bg-blue-700 disabled:opacity-60 disabled:cursor-wait text-white font-semibold rounded-lg transition-colors">
              {submitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleCode}
            className="flex flex-col w-full bg-black bg-opacity-80 p-8 rounded-2xl shadow-2xl backdrop-blur-sm text-gray-200"
          >
            {mfa.mode === 'setup' ? (
              <>
                <p className="text-sm mb-3">
                  Première connexion administrateur : scannez ce QR code avec une application
                  d&apos;authentification (Google Authenticator, Authy, 1Password…).
                </p>
                {mfa.qr && <img src={mfa.qr} alt="QR code de double authentification" className="mx-auto mb-2 rounded-lg bg-white p-2 w-48 h-48" />}
                {mfa.secret && (
                  <p className="text-[11px] text-gray-400 text-center mb-4 break-all">
                    Ou saisissez la clé : <span className="font-mono text-gray-200">{mfa.secret}</span>
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm mb-4">Saisissez le code à 6 chiffres affiché dans votre application d&apos;authentification.</p>
            )}

            <label htmlFor="code" className="mb-1 text-xs uppercase tracking-widest text-gray-300">Code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7}
              placeholder="123 456" value={code} onChange={(e) => setCode(e.target.value)} required autoFocus
              className={`${inputClass} text-center text-2xl tracking-[0.4em] font-mono`} />

            {error && (
              <p role="alert" className="mb-4 px-3 py-2 text-sm text-red-200 bg-red-900/50 border border-red-500/40 rounded-lg text-center">{error}</p>
            )}

            <button type="submit" disabled={submitting}
              className="p-3 bg-blue-500 hover:bg-blue-600 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors">
              {submitting ? 'Vérification…' : 'Valider'}
            </button>
            <button type="button" onClick={() => { setMfa(null); setCode(''); setError(''); }}
              className="mt-3 text-xs text-gray-400 hover:text-white">
              ← Revenir
            </button>
          </form>
        )}

        <p className="mt-6 text-xs text-white/70 drop-shadow">
          © {new Date().getFullYear()} Renov Habitat — CRM interne
        </p>
      </div>
    </div>
  );
};

export default HomePage;
