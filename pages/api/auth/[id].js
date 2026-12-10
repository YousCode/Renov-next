import mongoose from 'mongoose';
import User, { ROLES } from '../../../models/user';
import { capture } from '../../../sentry.js';
import { requireAuth, signSession, buildAuthCookie, registerFailure, isLocked } from '../../../lib/auth';
import { validatePassword } from '../../../utils/validatePassword';
import { logAction } from '../../../lib/journal';

// Ce qu'un utilisateur peut modifier sur son propre compte
// (changer son propre mot de passe exige l'actuel : current_password)
const SELF_EDITABLE = ['name', 'language', 'password', 'logout_all'];
// En plus pour un admin : rôle, activation du compte, remise à zéro 2FA, déconnexion forcée
const ADMIN_EDITABLE = [...SELF_EDITABLE, 'role', 'status', 'mfa_reset', 'logout_all'];

async function handler(req, res) {
  const { id } = req.query;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).send({ ok: false, code: 'INVALID_ID' });
  }

  const isAdmin = req.user.role === 'admin';
  const isSelf = req.user._id === String(id);
  if (!isAdmin && !isSelf) {
    return res.status(403).send({ ok: false, code: 'FORBIDDEN' });
  }

  if (req.method === 'GET') {
    try {
      const user = await User.findById(id);
      if (!user) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });
      return res.status(200).send({ ok: true, data: user.toSafeJSON() });
    } catch (error) {
      capture(error);
      return res.status(500).send({ ok: false, code: 'SERVER_ERROR' });
    }
  }

  if (req.method !== 'PUT') {
    res.setHeader('Allow', ['GET', 'PUT']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  try {
    const allowed = isAdmin ? ADMIN_EDITABLE : SELF_EDITABLE;
    const body = req.body || {};
    const updates = Object.fromEntries(
      Object.entries(body).filter(([k, v]) => allowed.includes(k) && v !== undefined && v !== '')
    );

    // Un admin ne peut pas se retirer ses propres droits ni se désactiver (risque de se bloquer dehors)
    if (isSelf && (('role' in updates && updates.role !== 'admin' && req.user.role === 'admin') || updates.status === 'REFUSED')) {
      return res.status(400).send({ ok: false, code: 'CANNOT_DEMOTE_SELF' });
    }
    if ('role' in updates && !ROLES.includes(updates.role)) {
      return res.status(400).send({ ok: false, code: 'INVALID_ROLE' });
    }
    if ('status' in updates && !['ACCEPTED', 'REFUSED'].includes(updates.status)) {
      return res.status(400).send({ ok: false, code: 'INVALID_STATUS' });
    }
    if (updates.password && !validatePassword(String(updates.password))) {
      return res.status(400).send({ ok: false, code: 'PASSWORD_NOT_VALIDATED' });
    }

    const user = await User.findById(id).select(isSelf && updates.password ? '+password' : '');
    if (!user) return res.status(404).send({ ok: false, code: 'USER_NOT_FOUND' });

    // Sur son propre compte, un nouveau mot de passe n'est accepté qu'avec l'actuel
    // (une session laissée ouverte ne suffit pas à prendre le compte)
    if (isSelf && updates.password) {
      if (isLocked(user)) return res.status(429).send({ ok: false, code: 'ACCOUNT_LOCKED' });
      const current = typeof body.current_password === 'string' ? body.current_password : '';
      if (!current || !(await user.comparePassword(current))) {
        await registerFailure(user._id);
        return res.status(400).send({ ok: false, code: 'CURRENT_PASSWORD_INVALID' });
      }
    }

    const before = { role: user.role, status: user.status, name: user.name };
    // Changement de mot de passe, de rôle, désactivation, 2FA réinitialisée :
    // toutes les sessions ouvertes de ce compte sont fermées
    let revoke = false;

    if (updates.name !== undefined) user.name = String(updates.name).slice(0, 100);
    if (updates.language !== undefined && ['fr', 'en'].includes(updates.language)) user.language = updates.language;
    if (updates.password) { user.password = String(updates.password); revoke = true; }
    if (updates.role && updates.role !== user.role) { user.role = updates.role; revoke = true; }
    if (updates.status && updates.status !== user.status) {
      user.status = updates.status;
      if (updates.status === 'REFUSED') revoke = true;
    }
    if (updates.mfa_reset) {
      user.set({ mfa_enabled: false, admin_pin: undefined, pin_length: undefined, mfa_secret: undefined, mfa_pending_secret: undefined });
      revoke = true;
    }
    if (updates.logout_all) revoke = true;
    if (updates.password || updates.status === 'ACCEPTED') user.set({ failed_logins: 0, locked_until: null });
    if (revoke) user.session_version = (user.session_version || 0) + 1;

    await user.save();

    // Si l'utilisateur modifie son propre compte, on lui redonne une session valide
    if (isSelf && revoke) {
      res.setHeader('Set-Cookie', buildAuthCookie(signSession(user, { mfa: user.role === 'admin' })));
    }

    await logAction(req, {
      type: 'utilisateur',
      action: 'update',
      target: user._id,
      label: user.email,
      changes: [
        ...(updates.password ? [{ field: 'mot de passe', before: '•••', after: 'modifié' }] : []),
        ...(before.role !== user.role ? [{ field: 'rôle', before: before.role, after: user.role }] : []),
        ...(before.status !== user.status ? [{ field: 'statut', before: before.status, after: user.status }] : []),
        ...(updates.mfa_reset ? [{ field: 'Code admin', before: 'créé', after: 'réinitialisé' }] : []),
        ...(updates.logout_all ? [{ field: 'sessions', before: '', after: 'toutes fermées' }] : []),
        ...(before.name !== user.name ? [{ field: 'nom', before: before.name, after: user.name }] : []),
      ],
    });

    return res.status(200).send({ ok: true, data: user.toSafeJSON() });
  } catch (error) {
    capture(error);
    return res.status(500).send({ ok: false, code: 'SERVER_ERROR' });
  }
}

// allowReadOnly : un compte « lecture » peut quand même changer son nom / mot de passe
export default requireAuth(handler, { allowReadOnly: true });
