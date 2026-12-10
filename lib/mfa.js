import bcrypt from "bcryptjs";
import User from "../models/user";

// Deuxième étape des administrateurs : un code personnel de 4 à 6 chiffres,
// choisi à la première connexion. Stocké haché (bcrypt), jamais en clair.

const PIN_RE = /^\d{4,6}$/;

/** Refuse les codes trop faciles à deviner : 0000, 1111, 1234, 9876… */
export function pinProblem(pin) {
  if (!PIN_RE.test(pin)) return "PIN_FORMAT";
  if (/^(\d)\1+$/.test(pin)) return "PIN_TOO_SIMPLE";
  const digits = pin.split("").map(Number);
  const step = digits[1] - digits[0];
  if ((step === 1 || step === -1) && digits.every((d, i) => i === 0 || d - digits[i - 1] === step)) return "PIN_TOO_SIMPLE";
  return null;
}

const clean = (v) => String(v ?? "").replace(/\s/g, "");

/**
 * Prépare l'étape « code » d'un admin qui vient de donner son mot de passe.
 * - code déjà créé → mode "verify" (+ longueur du code, pour l'affichage)
 * - pas encore de code → mode "setup" : il le crée maintenant
 */
export async function startMfa(user) {
  const u = await User.findById(user._id).select("+admin_pin pin_length");
  if (u?.admin_pin) return { mode: "verify", extra: { pinLength: u.pin_length || 4 } };
  return { mode: "setup", extra: {} };
}

/**
 * Vérifie le code, ou le crée si l'admin n'en a pas encore.
 * Retourne { ok, user, activated?, problem? }
 */
export async function checkMfaCode(userId, code) {
  const user = await User.findById(userId).select("+admin_pin");
  if (!user) return { ok: false };
  const pin = clean(code);

  if (user.admin_pin) {
    if (!PIN_RE.test(pin)) return { ok: false, user };
    return { ok: await bcrypt.compare(pin, user.admin_pin), user };
  }

  // Première connexion : création du code
  const problem = pinProblem(pin);
  if (problem) return { ok: false, user, problem };
  user.set({
    admin_pin: await bcrypt.hash(pin, 10),
    pin_length: pin.length,
    mfa_enabled: true,
    // anciens secrets Google Authenticator, plus utilisés
    mfa_secret: undefined,
    mfa_pending_secret: undefined,
  });
  await user.save();
  return { ok: true, user, activated: true };
}
