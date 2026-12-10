import connectToDatabase from '../../../lib/mongodb';
import User from '../../../models/user';
import { validatePassword } from '../../../utils/validatePassword'; // Assurez-vous d'avoir cette fonction utilitaire
import { requireAuth } from '../../../lib/auth';
import { ROLES } from '../../../models/user';
import { logAction } from '../../../lib/journal';

// Création de compte réservée aux admins (pas d'inscription publique : sinon
// n'importe qui pourrait se créer un accès à la base clients)
async function handler(req, res) {
  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).send({ ok: false, code: "DB_UNAVAILABLE" });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  try {
    const { password, name, phone, workspace_id, workspace_name } = req.body;
    const role = ROLES.includes(req.body.role) ? req.body.role : 'normal';
    // normaliser l'email pour éviter les comptes en double (Casse/espaces)
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!email) return res.status(400).send({ ok: false, code: "EMAIL_REQUIRED" });
    if (!workspace_id) return res.status(400).send({ ok: false, code: "WORKSPACE_ID_REQUIRED" });

    if (password && !validatePassword(password)) return res.status(400).send({ ok: false, code: "PASSWORD_NOT_VALIDATED" });

    const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let user = await User.findOne({ email: { $regex: `^${escaped}$`, $options: "i" } });

    if (user && user.registered_at) return res.status(400).send({ ok: false, code: "USER_ALREADY_REGISTERED" });

    if (user) {
      user.set({ password, phone, role, status: "ACCEPTED", registered_at: Date.now(), invitation_token: null, invitation_expires: null });
      await user.save();
    } else {
      user = await User.create({
        name,
        email,
        password,
        phone,
        workspace_id,
        workspace_name,
        role,
        registered_at: Date.now(),
        status: "ACCEPTED",
      });
    }

    await logAction(req, { type: 'utilisateur', action: 'create', target: user._id, label: email, changes: [{ field: 'rôle', before: null, after: role }] });
    const safeUser = user.toSafeJSON();
    return res.status(201).send({ user: safeUser, ok: true });
  } catch (error) {
    console.error("signup:", error);
    if (error.code === 11000) return res.status(409).send({ ok: false, code: "USER_ALREADY_REGISTERED" });
    return res.status(500).send({ ok: false, code: "SERVER_ERROR" });
  }
}

export default requireAuth(handler, { roles: ['admin'] });
