import connectToDatabase from '../../../lib/mongodb';
import {
  verifyToken, signSession, buildAuthCookie, asString, isLocked, registerFailure,
  tooManyAttempts, clientIp,
} from '../../../lib/auth';
import { checkMfaCode } from '../../../lib/mfa';
import User from '../../../models/user';

// POST /api/auth/mfa { ticket, code } — 2e étape de connexion des administrateurs :
// vérifie leur code (4 à 6 chiffres) ou le crée à la première connexion
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  if (tooManyAttempts(`mfa-ip:${clientIp(req)}`)) {
    return res.status(429).send({ ok: false, code: "TOO_MANY_ATTEMPTS", retryInSec: 900 });
  }

  const ticket = verifyToken(asString(req.body?.ticket), "mfa");
  if (!ticket) return res.status(401).send({ ok: false, code: "MFA_TICKET_EXPIRED" });

  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).send({ ok: false, code: "DB_UNAVAILABLE" });
  }

  try {
    // Compte, session et blocage vérifiés AVANT de lire ou créer le code
    const current = await User.findById(ticket._id);
    if (!current || current.status === "REFUSED" || (current.session_version || 0) !== (ticket.sv || 0)) {
      return res.status(401).send({ ok: false, code: "MFA_TICKET_EXPIRED" });
    }
    if (isLocked(current)) {
      const retryInSec = Math.ceil((new Date(current.locked_until) - Date.now()) / 1000);
      return res.status(429).send({ ok: false, code: "ACCOUNT_LOCKED", retryInSec });
    }

    const { ok, user, activated, problem } = await checkMfaCode(ticket._id, req.body?.code);
    if (!user) return res.status(401).send({ ok: false, code: "MFA_TICKET_EXPIRED" });
    // Création du code refusée (trop simple, mauvais format) : pas un échec de connexion
    if (problem) {
      return res.status(400).send({ ok: false, code: problem });
    }
    if (!ok) {
      const delay = await registerFailure(user._id);
      return res.status(401).send({ ok: false, code: "MFA_CODE_INVALID", ...(delay ? { retryInSec: Math.ceil(delay / 1000) } : {}) });
    }

    user.set({ failed_logins: 0, locked_until: null, last_login_at: Date.now() });
    await user.save();
    res.setHeader('Set-Cookie', buildAuthCookie(signSession(user, { mfa: true })));
    return res.status(200).send({
      ok: true,
      activated: Boolean(activated),
      user: { _id: user._id, email: user.email, name: user.name, language: user.language, role: user.role },
      redirect: '/dashboard',
    });
  } catch (error) {
    console.error("Erreur 2FA:", error);
    return res.status(500).send({ ok: false, code: "SERVER_ERROR" });
  }
}
