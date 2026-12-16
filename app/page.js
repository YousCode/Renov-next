"use client";
// Écran de connexion façon écran verrouillé ADAT. Même logique qu'avant : POST /api/auth/signin puis bureau.
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { setUser } from '../redux/reducers/authReducer';
import { PRESET } from '@/components/adat/preset';

const HomePage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(null);
  const router = useRouter();
  const dispatch = useDispatch();

  const user = useSelector((state) => state.Auth.user);

  useEffect(() => {
    if (user) {
      router.push('/dashboard');
    }
  }, [user, router]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const response = await axios.post('/api/auth/signin', { email, password });
      if (response.data.ok) {
        const { _id, email, name, language, role, canManage } = response.data.user;
        dispatch(setUser({ _id, email, name, language, role, canManage }));
        router.push('/dashboard');
      } else {
        setError('Email ou mot de passe incorrect');
      }
    } catch (err) {
      setError('Email ou mot de passe incorrect');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="adat">
      <div className="adat-lock" style={{ backgroundImage: `url('${PRESET.wallpaper}')` }}>
        <div className="adat-lockin">
          <div className="lt" suppressHydrationWarning>
            {now ? now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ' '}
          </div>
          <div className="ld" suppressHydrationWarning>
            {now ? now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : ' '}
          </div>
          <img src={PRESET.logo} alt={PRESET.brand} className="lg" />
          <h1 className="lb2">Connexion</h1>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email" className="sr-only">Email</label>
            <input
              id="email"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="adat-in"
            />
            <label htmlFor="password" className="sr-only">Mot de passe</label>
            <input
              id="password"
              type="password"
              placeholder="Mot de passe"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="adat-in"
            />

            {error && <p className="adat-err" role="alert">{error}</p>}

            <button type="submit" disabled={submitting} className="adat-btn">
              {submitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        </div>
        <p className="foot">
          © {new Date().getFullYear()} {PRESET.brand} · CRM sur mesure <b>{PRESET.os}</b>
        </p>
      </div>
    </main>
  );
};

export default HomePage;
