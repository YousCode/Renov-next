import mongoose from "mongoose";
import connectToDatabase from "../../../lib/mongodb";
import { requireAuth } from "../../../lib/auth";
import { sanitizeVente } from "../../../lib/venteFields";
import { logAction, diffFields, venteLabel } from "../../../lib/journal";
import Vente from "../../../models/ventes";

async function handler(req, res) {
  if (!mongoose.isValidObjectId(req.query.id)) {
    return res.status(400).json({ success: false, message: "Identifiant invalide" });
  }

  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).json({ success: false, message: "Base de données indisponible" });
  }

  switch (req.method) {
    case "GET":    return getVenteById(req, res);
    case "PUT":    return updateVente(req, res);
    case "DELETE": return deleteVente(req, res);
    default:
      res.setHeader("Allow", ["GET", "PUT", "DELETE"]);
      return res.status(405).end(`Method ${req.method} Not Allowed`);
  }
}

async function getVenteById(req, res) {
  try {
    const vente = await Vente.findById(req.query.id).lean().exec();
    if (!vente) return res.status(404).json({ success: false, message: "Vente non trouvée" });
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ success: true, data: vente });
  } catch (err) {
    console.error("GET vente:", err);
    return res.status(500).json({ success: false, message: "Erreur serveur" });
  }
}

async function updateVente(req, res) {
  const { data, errors } = sanitizeVente(req.body);
  if (errors.length) return res.status(400).json({ success: false, message: errors.join(", ") });

  try {
    const vente = await Vente.findById(req.query.id).exec();
    if (!vente) return res.status(404).json({ success: false, message: "Vente non trouvée" });

    const changes = diffFields(vente.toObject(), data);
    vente.set({ ...data, updatedAt: new Date() });
    // save() (et non findByIdAndUpdate) pour exécuter les hooks : format du
    // NUMERO BC et recalcul de la commission
    await vente.save({ validateModifiedOnly: true });
    if (changes.length) {
      await logAction(req, { type: "vente", action: "update", target: vente._id, label: venteLabel(vente), changes });
    }
    return res.status(200).json({ success: true, data: vente.toObject() });
  } catch (err) {
    console.error("PUT vente:", err);
    return res.status(400).json({ success: false, message: err.message });
  }
}

// Suppression = mise à la corbeille (récupérable par un admin)
async function deleteVente(req, res) {
  try {
    const vente = await Vente.findOneAndUpdate(
      { _id: req.query.id },
      { deletedAt: new Date(), deletedBy: req.user._id },
      { new: true },
    ).lean().exec();
    if (!vente) return res.status(404).json({ success: false, message: "Vente non trouvée" });
    await logAction(req, { type: "vente", action: "delete", target: vente._id, label: venteLabel(vente) });
    return res.status(200).json({ success: true, message: "Vente placée dans la corbeille" });
  } catch (err) {
    console.error("DELETE vente:", err);
    return res.status(500).json({ success: false, message: "Erreur serveur" });
  }
}

// Données clients : accès réservé aux utilisateurs authentifiés
export default requireAuth(handler);
