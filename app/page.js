"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { setUser } from '../redux/reducers/authReducer';

const HomePage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const dispatch = useDispatch();

  const user = useSelector((state) => state.Auth.user);

  useEffect(() => {
    if (user) {
      router.push('/dashboard');
    }
  }, [user, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const response = await axios.post('/api/auth/signin', { email, password });
      if (response.data.ok) {
        const { _id, email, name, language, role } = response.data.user;
        dispatch(setUser({ _id, email, name, language, role }));
        router.push('/dashboard');
      } else {
        setError('Email ou mot de passe incorrect. Vérifiez la saisie puis réessayez.');
      }
    } catch (err) {
      setError('Email ou mot de passe incorrect. Vérifiez la saisie puis réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rh-app min-h-screen grid lg:grid-cols-[1.1fr_1fr]">
      {/* Visuel */}
      <aside className="relative h-56 sm:h-72 lg:h-auto overflow-hidden">
        <img src="/explore-bg.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-rh-forest via-rh-forest/50 to-rh-forest/60" />
        <div className="relative h-full flex flex-col justify-between p-6 sm:p-10 lg:p-14 text-white">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" className="h-12 w-12 object-contain" />
            <span className="font-display text-2xl">Renove Habitat</span>
          </div>
          <p className="hidden lg:block font-display text-[clamp(2.25rem,1.5rem+2vw,3.5rem)] leading-[1.02] max-w-[14ch]">
            Rendez-vous, ventes et chantiers, au même endroit.
          </p>
        </div>
      </aside>

      {/* Formulaire */}
      <main className="flex flex-col justify-start lg:justify-center px-6 py-10 sm:px-12 lg:px-20">
        <div className="w-full max-w-sm mx-auto lg:mx-0">
          <h1 className="rh-title">Connexion</h1>
          <p className="rh-sub mt-2 mb-8">Accédez au CRM avec votre adresse professionnelle.</p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="rh-label">Email</label>
              <input
                id="email"
                type="email"
                placeholder="vous@renove-habitat.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                className="rh-input h-11"
              />
            </div>

            <div>
              <label htmlFor="password" className="rh-label">Mot de passe</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="rh-input h-11 pr-20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-md text-[13px] font-medium text-rh-muted hover:text-rh-ink hover:bg-rh-canvas rh-focus"
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Masquer' : 'Afficher'}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="px-3.5 py-2.5 text-sm text-[#8f2424] bg-[#fdf2f2] border border-[#f3c9c9] rounded-lg">
                {error}
              </p>
            )}

            <button type="submit" disabled={submitting} className="rh-btn rh-btn-primary w-full h-11 text-[15px]">
              {submitting && <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />}
              {submitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>

          <p className="mt-10 text-xs text-rh-muted">
            © {new Date().getFullYear()} Renove Habitat, CRM interne
          </p>
        </div>
      </main>
    </div>
  );
};

export default HomePage;
