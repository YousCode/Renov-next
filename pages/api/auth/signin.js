import connectToDatabase from '../../../lib/mongodb';
import User from '../../../models/user';
import {
  signSession, signMfaTicket, buildAuthCookie, tooManyAttempts, clientIp,
  escapeRegex, asString, isLocked, registerFailure,
} from '../../../lib/auth';
import { startMfa } from '../../../lib/mfa';

const publicUser = (u) => ({ _id: u._id, email: u.email, name: u.name, language: u.language, role: u.role });

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  const email = asString(req.body?.email).trim();
  const password = asString(req.body?.password);
  if (!email || !password) return res.status(400).send({ ok: false, code: "EMAIL_AND_PASSWORD_REQUIRED" });

  if (tooManyAttempts(`ip:${clientIp(req)}`)) {
    return res.status(429).send({ ok: false, code: "TOO_MANY_ATTEMPTS", retryInSec: 900 });
  }

  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).send({ ok: false, code: "DB_UNAVAILABLE" });
  }

  try {
    // La base contient des doublons d'emails à la casse près (ex. Martyrabord@ / martyrabord@) :
    // on teste le mot de passe sur chaque compte correspondant, correspondance exacte en premier.
    const candidates = await User.find({ email: { $regex: `^${escapeRegex(email)}$`, $options: "i" } })
      .select('+password');
    candidates.sort((x, y) => (y.email === email) - (x.email === email));

    // Compte bloqué temporairement : on ne teste même pas le mot de passe
    const locked = candidates.find(isLocked);
    if (locked && candidates.every(isLocked)) {
      const retryInSec = Math.ceil((new Date(locked.locked_until) - Date.now()) / 1000);
      return res.status(429).send({ ok: false, code: "ACCOUNT_LOCKED", retryInSec });
    }

    let user = null;
    for (const candidate of candidates) {
      if (isLocked(candidate)) continue;
      if (await candidate.comparePassword(password)) { user = candidate; break; }
    }

    if (!user) {
      // compter l'échec sur chaque compte visé (sans révéler s'il existe)
      let delay = 0;
      for (const c of candidates) delay = Math.max(delay, await registerFailure(c._id));
      return res.status(401).send({
        ok: false,
        code: "EMAIL_OR_PASSWORD_INVALID",
        ...(delay ? { retryInSec: Math.ceil(delay / 1000) } : {}),
      });
    }

    if (user.status === "REFUSED") {
      return res.status(403).send({ ok: false, code: "ACCOUNT_DISABLED" });
    }

    user.set({ failed_logins: 0, locked_until: null });

    // Administrateur : la double authentification est obligatoire
    if (user.role === "admin") {
      await user.save();
      const ticket = signMfaTicket(user);
      const mfa = await startMfa(user);
      return res.status(200).send({ ok: true, mfa: mfa.mode, ticket, ...mfa.extra });
    }

    user.set({ last_login_at: Date.now() });
    await user.save();
    res.setHeader('Set-Cookie', buildAuthCookie(signSession(user)));
    return res.status(200).send({ ok: true, user: publicUser(user), redirect: '/dashboard' });
  } catch (error) {
    console.error("Erreur lors de la connexion:", error);
    return res.status(500).send({ ok: false, code: "SERVER_ERROR" });
  }
}
