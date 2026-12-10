import { authenticator } from "otplib";
import QRCode from "qrcode";
import User from "../models/user";
import { encryptSecret, decryptSecret } from "./auth";

// Codes à 6 chiffres toutes les 30 s ; on accepte le code précédent/suivant (décalage d'horloge)
authenticator.options = { window: 1 };

const ISSUER = "Renov Habitat CRM";

/**
 * Prépare l'étape 2FA d'un admin qui vient de donner son mot de passe.
 * - déjà configurée → mode "verify"
 * - jamais configurée → nouveau secret en attente + QR code → mode "setup"
 */
export async function startMfa(user) {
  if (user.mfa_enabled) return { mode: "verify", extra: {} };

  const secret = authenticator.generateSecret();
  await User.updateOne({ _id: user._id }, { mfa_pending_secret: encryptSecret(secret) });
  const otpauth = authenticator.keyuri(user.email, ISSUER, secret);
  const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 });
  return { mode: "setup", extra: { qr, secret } };
}

/** Vérifie un code ; active la 2FA si c'était la première configuration. */
export async function checkMfaCode(userId, code) {
  const user = await User.findById(userId).select("+mfa_secret +mfa_pending_secret");
  if (!user) return { ok: false };
  const clean = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return { ok: false, user };

  if (user.mfa_enabled && user.mfa_secret) {
    return { ok: authenticator.check(clean, decryptSecret(user.mfa_secret)), user };
  }
  if (user.mfa_pending_secret) {
    const secret = decryptSecret(user.mfa_pending_secret);
    if (!authenticator.check(clean, secret)) return { ok: false, user };
    user.set({ mfa_secret: user.mfa_pending_secret, mfa_pending_secret: undefined, mfa_enabled: true });
    await user.save();
    return { ok: true, user, activated: true };
  }
  return { ok: false, user };
}
