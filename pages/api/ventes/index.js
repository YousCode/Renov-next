import connectToDatabase from "../../../lib/mongodb";
import { requireAuth } from "../../../lib/auth";
import { sanitizeVente } from "../../../lib/venteFields";
import { logAction, venteLabel } from "../../../lib/journal";
import Vente from "../../../models/ventes";

async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", ["GET", "POST"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).json({ success: false, message: "Base de données indisponible" });
  }

  return req.method === "GET" ? getAllVentes(req, res) : addVente(req, res);
}

async function getAllVentes(req, res) {
  try {
    const { date, month, year, from, to } = req.query;
    let query = {};

    if (date) {
      const start = new Date(String(date));
      if (isNaN(start.getTime())) {
        return res.status(400).json({ success: false, message: "date invalide" });
      }
      start.setUTCHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setUTCDate(start.getUTCDate() + 1);
      query = { "DATE DE VENTE": { $gte: start, $lt: end } };
    } else if (month !== undefined && year !== undefined) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      if (isNaN(m) || isNaN(y)) {
        return res.status(400).json({ success: false, message: "month et year doivent être des entiers" });
      }
      query = {
        "DATE DE VENTE": {
          $gte: new Date(Date.UTC(y, m, 1)),
          $lt:  new Date(Date.UTC(y, m + 1, 1)),
        },
      };
    } else if (from || to) {
      const range = {};
      if (from) range.$gte = new Date(String(from));
      if (to) range.$lt = new Date(String(to));
      if (Object.values(range).some((d) => isNaN(d.getTime()))) {
        return res.status(400).json({ success: false, message: "from/to invalides" });
      }
      query = { "DATE DE VENTE": range };
    }

    // pagination optionnelle : ?limit=100&page=1 (sans limit, tout est renvoyé)
    const limit = Math.min(parseInt(req.query.limit, 10) || 0, 1000);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    let find = Vente.find(query).sort({ "DATE DE VENTE": -1 });
    if (limit > 0) find = find.skip((page - 1) * limit).limit(limit);

    const ventes = await find.lean().exec();
    const totalItems = limit > 0 ? await Vente.countDocuments(query) : ventes.length;

    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ success: true, data: ventes, totalItems });
  } catch (err) {
    console.error("GET ventes:", err);
    return res.status(500).json({ success: false, message: "Erreur serveur" });
  }
}

async function addVente(req, res) {
  const { data, errors } = sanitizeVente(req.body);
  if (!data["NOM DU CLIENT"]) errors.push("NOM DU CLIENT est requis");
  if (!data["NUMERO BC"]) errors.push("NUMERO BC est requis");
  if (!data["DATE DE VENTE"]) errors.push("DATE DE VENTE est requise");
  if (errors.length) {
    return res.status(400).json({ success: false, message: [...new Set(errors)].join(", ") });
  }

  try {
    const vente = new Vente(data);
    await vente.save();
    await logAction(req, { type: "vente", action: "create", target: vente._id, label: venteLabel(vente) });
    return res.status(201).json({ success: true, data: vente.toObject() });
  } catch (err) {
    console.error("POST vente:", err);
    return res.status(400).json({ success: false, message: err.message });
  }
}

// Données clients : accès réservé aux utilisateurs authentifiés
export default requireAuth(handler);
