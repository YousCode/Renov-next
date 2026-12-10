import crypto from "crypto";
import jwt from "jsonwebtoken";
import config from "../config";
import connectToDatabase from "./mongodb";
import User from "../models/user";

// Une seule source de vérité pour le secret et la durée de session
export const JWT_SECRET = config.secret;
export const SESSION_DAYS = 30;
const SESSION_SECONDS = 60 * 60 * 24 * SESSION_DAYS;

// ─── Jetons ────────────────────────────────────────────────────────────
// Session : { _id, role, sv (version de session), mfa (2FA validée) }
export const signSession = (user, { mfa = false } = {}) =>
  jwt.sign(
    { _id: String(user._id), role: user.role, sv: user.session_version || 0, mfa: Boolean(mfa) },
    JWT_SECRET,
    { expiresIn: `${SESSION_DAYS}d`, audience: "session" },
  );

// Ticket court entre le mot de passe et le code 2FA
export const signMfaTicket = (user) =>
  jwt.sign({ _id: String(user._id), sv: user.session_version || 0 }, JWT_SECRET, { expiresIn: "5m", audience: "mfa" });

export const verifyToken = (token, audience = "session") => {
  try { return jwt.verify(token, JWT_SECRET, { audience }); }
  catch { return null; }
};

// ─── Cookies ───────────────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === "production";

export const buildAuthCookie = (token) => {
  const parts = [`jwt=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${SESSION_SECONDS}`];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
};

export const buildClearAuthCookie = () => {
  const parts = ["jwt=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
};

// ─── Session vérifiée en base ──────────────────────────────────────────
// Le jeton seul ne suffit pas : on relit le compte à chaque requête pour que
// désactiver un compte, changer un rôle ou un mot de passe prenne effet tout de suite.
export async function getSessionUser(req) {
  const token = req?.cookies?.jwt;
  if (!token || typeof token !== "string") return { error: "NOT_AUTHENTICATED" };
  const decoded = verifyToken(token, "session");
  if (!decoded) return { error: "INVALID_TOKEN" };

  await connectToDatabase();
  const user = await User.findById(decoded._id).lean();
  if (!user) return { error: "USER_NOT_FOUND" };
  if (user.status === "REFUSED") return { error: "ACCOUNT_DISABLED" };
  if ((user.session_version || 0) !== (decoded.sv || 0)) return { error: "SESSION_REVOKED" };
  // Un administrateur doit avoir validé sa double authentification
  if (user.role === "admin" && !decoded.mfa) return { error: "MFA_REQUIRED" };

  return { user };
}

const READ_METHODS = ["GET", "HEAD", "OPTIONS"];

/**
 * Protège une route API.
 * - roles : rôles autorisés (par défaut tous les comptes connectés)
 * - allowReadOnly : laisser le rôle « lecture » écrire (ex. changer son propre mot de passe)
 */
export const requireAuth = (handler, { roles, allowReadOnly = false } = {}) =>
  async (req, res) => {
    let session;
    try {
      session = await getSessionUser(req);
    } catch (err) {
      console.error("Auth DB error:", err);
      return res.status(503).json({ success: false, ok: false, message: "Base de données indisponible" });
    }
    if (session.error) {
      return res.status(401).json({ success: false, ok: false, code: session.error, message: "Unauthorized" });
    }
    const { user } = session;
    if (roles && !roles.includes(user.role)) {
      return res.status(403).json({ success: false, ok: false, code: "FORBIDDEN", message: "Forbidden" });
    }
    if (user.role === "lecture" && !allowReadOnly && !READ_METHODS.includes(req.method)) {
      return res.status(403).json({ success: false, ok: false, code: "READ_ONLY", message: "Compte en lecture seule" });
    }
    req.user = { _id: String(user._id), role: user.role, name: user.name, email: user.email };
    return handler(req, res);
  };

// ─── Blocage progressif (même règle qu'ADAT) ───────────────────────────
// 5 échecs → 30 s d'attente, puis l'attente double à chaque nouvel échec (max 1 h).
const FREE_ATTEMPTS = 5;
export const lockDelayMs = (failures) =>
  failures < FREE_ATTEMPTS ? 0 : Math.min(30_000 * 2 ** (failures - FREE_ATTEMPTS), 60 * 60 * 1000);

export async function registerFailure(userId) {
  const user = await User.findByIdAndUpdate(userId, { $inc: { failed_logins: 1 } }, { new: true }).lean();
  const delay = lockDelayMs(user?.failed_logins || 0);
  if (delay) await User.updateOne({ _id: userId }, { locked_until: new Date(Date.now() + delay) });
  return delay;
}

export const isLocked = (user) => user?.locked_until && new Date(user.locked_until) > new Date();

// Limiteur par adresse IP (mémoire de l'instance) : freine le balayage de nombreux emails
const attempts = new Map();
export const tooManyAttempts = (key, { max = 30, windowMs = 15 * 60 * 1000 } = {}) => {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.start > windowMs) {
    attempts.set(key, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
};

export const clientIp = (req) =>
  String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
    .split(",")[0]
    .trim();

// ─── Chiffrement des secrets 2FA ───────────────────────────────────────
const encKey = () =>
  crypto.createHash("sha256").update(process.env.MFA_ENCRYPTION_KEY || `mfa:${JWT_SECRET}`).digest();

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(payload) {
  const [iv, tag, enc] = String(payload).split(".").map((s) => Buffer.from(s, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", encKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

// ─── Divers ────────────────────────────────────────────────────────────
// Sanitize a value before using it in a Mongo query — kills `$gt`/`$ne` injection.
export const asString = (v) => (typeof v === "string" ? v : "");
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
