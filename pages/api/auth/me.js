import { getSessionUser } from '../../../lib/auth';

export default async function handler(req, res) {
  // Pas de cookie : réponse immédiate, sans aller-retour Mongo
  if (!req.cookies?.jwt) {
    return res.status(401).json({ ok: false, code: "NOT_AUTHENTICATED" });
  }

  try {
    const { user, error } = await getSessionUser(req);
    if (error) return res.status(401).json({ ok: false, code: error });
    res.setHeader('Cache-Control', 'private, no-store');
    const { _id, email, name, language, role, mfa_enabled, last_login_at } = user;
    return res.status(200).json({ ok: true, user: { _id, email, name, language, role, mfa_enabled, last_login_at } });
  } catch (error) {
    console.error("Error fetching user:", error);
    return res.status(503).json({ ok: false, code: "DB_UNAVAILABLE" });
  }
}
