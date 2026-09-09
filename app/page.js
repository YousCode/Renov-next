"use client";
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { setUser } from '../redux/reducers/authReducer';

const HomePage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        setError('Email ou mot de passe incorrect');
      }
    } catch (err) {
      setError('Email ou mot de passe incorrect');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex items-center justify-center min-h-screen">
      <div className="absolute inset-0 bg-overlay opacity-50"></div> {/* Image de fond avec opacité */}
      <div className="relative z-10 flex flex-col items-center w-full max-w-sm px-4">
        <img src="/logo.png" alt="Renov Habitat" className="h-16 mb-4 drop-shadow-lg" />
        <h1 className="text-white mb-6 text-3xl font-semibold tracking-wide drop-shadow">
          Connexion
        </h1>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col w-full bg-black bg-opacity-80 p-8 rounded-2xl shadow-2xl backdrop-blur-sm"
        >
          <label htmlFor="email" className="mb-1 text-xs uppercase tracking-widest text-gray-300">
            Email
          </label>
          <input
            id="email"
            type="email"
            placeholder="vous@exemple.fr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="mb-4 p-3 text-black rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
          />

          <label htmlFor="password" className="mb-1 text-xs uppercase tracking-widest text-gray-300">
            Mot de passe
          </label>
          <input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="mb-4 p-3 text-black rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-shadow"
          />

          {error && (
            <p className="mb-4 px-3 py-2 text-sm text-red-200 bg-red-900/50 border border-red-500/40 rounded-lg text-center">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="p-3 bg-blue-500 hover:bg-blue-600 active:bg-blue-700 disabled:opacity-60 disabled:cursor-wait text-white font-semibold rounded-lg transition-colors"
          >
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
        </form>

        <p className="mt-6 text-xs text-white/70 drop-shadow">
          © {new Date().getFullYear()} Renov Habitat — CRM interne
        </p>
      </div>
    </div>
  );
};

export default HomePage;
