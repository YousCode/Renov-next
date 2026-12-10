import mongoose from "mongoose";
import { requireAuth, asString } from "../../lib/auth";
import Journal from "../../models/journal";

// GET /api/journal?target=<id>&type=vente&limit=100 — journal des actions (admins)
async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
  const query = {};
  const target = asString(req.query.target);
  const type = asString(req.query.type);
  if (target) {
    if (!mongoose.isValidObjectId(target)) return res.status(400).json({ success: false, message: "target invalide" });
    query.target = target;
  }
  if (["vente", "utilisateur", "connexion"].includes(type)) query.type = type;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);

  const data = await Journal.find(query).sort({ at: -1 }).limit(limit).lean();
  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json({ success: true, data });
}

export default requireAuth(handler, { roles: ["admin"] });
