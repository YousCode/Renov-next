import mongoose from 'mongoose';
import connectToDatabase from '../../../lib/mongodb';
import User from '../../../models/user';
import { capture } from '../../../sentry.js';
import { requireAuth } from '../../../lib/auth';
import { isTitulaireName } from '../../../utils/titulaires';
import { validatePassword } from '../../../utils/validatePassword';

// Champs qu'un utilisateur peut modifier sur son propre compte ; seul un titulaire peut changer le rôle
// et agir sur les comptes des autres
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

  const { canManage } = req.user;
  const isSelf = String(req.user._id) === String(id).toLowerCase();
  if (!canManage && !isSelf) {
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
      const allowed = canManage ? ADMIN_EDITABLE : SELF_EDITABLE;
      const updates = Object.fromEntries(
        Object.entries(req.body || {}).filter(([k, v]) => allowed.includes(k) && v !== undefined && v !== '')
      );
      if (isSelf && updates.role && updates.role !== req.user.role) {
        return res.status(400).send({ ok: false, code: 'SELF_ROLE' });
      }
      // Un titulaire peut être reconnu à son nom : personne ne peut prendre ce nom, ni le perdre, en modifiant son propre compte
      if (isSelf && updates.name) {
        const current = await User.findById(id).select('name');
        if (isTitulaireName(updates.name) !== isTitulaireName(current?.name)) {
          return res.status(403).send({ ok: false, code: 'NAME_RESERVED' });
        }
      }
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
  } else if (req.method === 'DELETE') {
    // Suppression d'un compte : titulaires uniquement. Les ventes ne sont pas touchées.
    try {
      if (!canManage) return res.status(403).send({ ok: false, code: 'FORBIDDEN' });
      if (isSelf) return res.status(400).send({ ok: false, code: 'SELF_DELETE' });

      const target = await User.findById(id).select('role');
      if (!target) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });
      if (target.role === 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1) {
        return res.status(400).send({ ok: false, code: 'LAST_ADMIN' });
      }
      await User.findByIdAndDelete(id);
      return res.status(200).send({ ok: true });
    } catch (error) {
      capture(error);
      return res.status(500).send({ ok: false, code: 'SERVER_ERROR' });
    }
  } else {
    res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}

export default requireAuth(handler);
