import connectToDatabase from "../../../lib/mongodb";
import { requireAuth, escapeRegex, asString } from "../../../lib/auth";
import Vente from "../../../models/ventes";

// GET /api/ventes/client?nom=DUPONT&tel=0612345678
// Toutes les ventes d'un client (nom exact, insensible à la casse ; téléphone optionnel).
// Remplace l'ancien passage de toutes les ventes en JSON dans l'URL.
async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
  }

  const nom = asString(req.query.nom).trim();
  const tel = asString(req.query.tel).replace(/\D/g, "");
  if (!nom && !tel) return res.status(400).json({ success: false, message: "nom ou tel requis" });

  try {
    await connectToDatabase();
  } catch (err) {
    console.error("DB connection failed:", err);
    return res.status(503).json({ success: false, message: "Base de données indisponible" });
  }

  try {
    const query = {};
    if (nom) query["NOM DU CLIENT"] = { $regex: `^\\s*${escapeRegex(nom)}\\s*$`, $options: "i" };
    if (tel) {
      // tolère les espaces/points entre les chiffres stockés
      query.TELEPHONE = { $regex: tel.split("").map(escapeRegex).join("[\\s.\\-]*") };
    }
    const ventes = await Vente.find(query).sort({ "DATE DE VENTE": -1 }).limit(500).lean().exec();
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ success: true, data: ventes, totalItems: ventes.length });
  } catch (err) {
    console.error("GET client:", err);
    return res.status(500).json({ success: false, message: "Erreur serveur" });
  }
}

export default requireAuth(handler);
