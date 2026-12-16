import jwt from "jsonwebtoken";
import config from "../config";
import connectToDatabase from "./mongodb";
import User from "../models/user";
import { canManageAccounts } from "../utils/titulaires";

// Même secret que signin/me (config.secret) : une seule source de vérité
export const JWT_SECRET = config.secret;

export const signToken = (payload, options = { expiresIn: "7d" }) =>
  jwt.sign(payload, JWT_SECRET, options);

export const verifyToken = (token) => {
  try { return jwt.verify(token, JWT_SECRET); }
  catch { return null; }
};

const isProd = process.env.NODE_ENV === "production";

export const buildAuthCookie = (token) => {
  const parts = [
    `jwt=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
};

export const buildClearAuthCookie = () => {
  const parts = ["jwt=", "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
};

export const getUserFromReq = (req) => {
  const token = req?.cookies?.jwt;
  if (!token || typeof token !== "string") return null;
  return verifyToken(token);
};

// Le jeton reste valable longtemps : à chaque requête on vérifie que le compte existe encore et quel est son rôle
// actuel. Un compte supprimé perd l'accès aussitôt, un admin rétrogradé perd ses droits aussitôt.
// manage : route réservée aux titulaires qui gèrent les comptes (utils/titulaires.js).
export const requireAuth = (handler, { manage = false } = {}) =>
  async (req, res) => {
    const token = getUserFromReq(req);
    if (!token) return res.status(401).json({ success: false, message: "Unauthorized" });

    let account;
    try {
      await connectToDatabase();
      account = await User.findById(token._id).select("role name email").lean();
    } catch (err) {
      // Dans le doute, on refuse
      console.error("Account check failed:", err);
      return res.status(503).json({ ok: false, success: false, code: "DB_UNAVAILABLE", message: "Database unavailable" });
    }
    if (!account) return res.status(401).json({ ok: false, success: false, code: "USER_NOT_FOUND", message: "Unauthorized" });

    const user = { ...token, role: account.role, canManage: canManageAccounts(account) };
    if (manage && !user.canManage) {
      return res.status(403).json({ ok: false, success: false, code: "FORBIDDEN", message: "Forbidden" });
    }
    req.user = user;
    return handler(req, res);
  };

// Sanitize a value before using it in a Mongo query — kills `$gt`/`$ne` injection.
export const asString = (v) => (typeof v === "string" ? v : "");
