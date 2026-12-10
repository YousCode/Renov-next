import mongoose from "mongoose";
import { requireAuth, asString } from "../../../lib/auth";
import { logAction, venteLabel } from "../../../lib/journal";
import Vente from "../../../models/ventes";

// GET  /api/ventes/corbeille                       → ventes supprimées (admins)
// POST /api/ventes/corbeille { id, action }        → action = "restore" | "purge"
async function handler(req, res) {
  if (req.method === "GET") {
    const ventes = await Vente.find({ deletedAt: { $ne: null } })
      .sort({ deletedAt: -1 })
      .limit(500)
      .populate("deletedBy", "name email")
      .lean();
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ success: true, data: ventes });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  const id = asString(req.body?.id);
  const action = asString(req.body?.action);
  if (!mongoose.isValidObjectId(id) || !["restore", "purge"].includes(action)) {
    return res.status(400).json({ success: false, message: "id et action (restore|purge) requis" });
  }

  const vente = await Vente.findOne({ _id: id, deletedAt: { $ne: null } }).lean();
  if (!vente) return res.status(404).json({ success: false, message: "Vente absente de la corbeille" });

  if (action === "restore") {
    await Vente.updateOne({ _id: id }, { $set: { deletedAt: null }, $unset: { deletedBy: 1 } });
  } else {
    // Suppression définitive : seulement depuis la corbeille
    await Vente.deleteOne({ _id: id, deletedAt: { $ne: null } });
  }
  await logAction(req, { type: "vente", action, target: vente._id, label: venteLabel(vente) });
  return res.status(200).json({ success: true });
}

export default requireAuth(handler, { roles: ["admin"] });
