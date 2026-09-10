import mongoose from 'mongoose';
import connectToDatabase from '../../../lib/mongodb';
import User from '../../../models/user';
import { capture } from '../../../sentry.js';
import { requireAuth } from '../../../lib/auth';
import { validatePassword } from '../../../utils/validatePassword';

// Champs qu'un utilisateur peut modifier sur son propre compte ; seul un admin peut changer le rôle
const SELF_EDITABLE = ['name', 'language', 'password'];
const ADMIN_EDITABLE = [...SELF_EDITABLE, 'role'];

async function handler(req, res) {
  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).send({ ok: false, code: "DB_UNAVAILABLE" });
  }

  const { id } = req.query;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).send({ ok: false, code: 'INVALID_ID' });
  }

  const isAdmin = req.user.role === 'admin';
  const isSelf = String(req.user._id) === String(id);
  if (!isAdmin && !isSelf) {
    return res.status(403).send({ ok: false, code: 'FORBIDDEN' });
  }

  if (req.method === 'GET') {
    try {
      const user = await User.findById(id).select('-password -invitation_token');
      if (!user) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });
      return res.status(200).send({ ok: true, data: user });
    } catch (error) {
      capture(error);
      return res.status(500).send({ ok: false, code: 'SERVER_ERROR' });
    }
  } else if (req.method === 'PUT') {
    try {
      const allowed = isAdmin ? ADMIN_EDITABLE : SELF_EDITABLE;
      const updates = Object.fromEntries(
        Object.entries(req.body || {}).filter(([k, v]) => allowed.includes(k) && v !== undefined && v !== '')
      );
      if (updates.password) {
        if (!validatePassword(updates.password)) {
          return res.status(400).send({ ok: false, code: 'PASSWORD_NOT_VALIDATED' });
        }
        const user = await User.findById(id);
        if (!user) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });
        user.password = updates.password;
        await user.save();
        delete updates.password; // Remove the password from updates after hashing
      }
      const user = await User.findByIdAndUpdate(id, updates, { new: true }).select('-password -invitation_token');
      if (!user) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });
      return res.status(200).send({ ok: true, data: user });
    } catch (error) {
      capture(error);
      return res.status(500).send({ ok: false, code: 'SERVER_ERROR' });
    }
  } else {
    res.setHeader('Allow', ['GET', 'PUT']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}

export default requireAuth(handler);
