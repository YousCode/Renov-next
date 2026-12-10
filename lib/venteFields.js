// Liste blanche + normalisation des champs d'une vente reçus par l'API.
// Empêche d'écrire _id/createdAt/opérateurs Mongo, et convertit proprement
// les montants saisis en français ("1 234,50", "20%") en nombres.

const STRING_FIELDS = [
  "CIVILITE", "NOM DU CLIENT", "prenom", "NUMERO BC", "TE", "ADRESSE DU CLIENT",
  "CODE INTERP etage", "VILLE", "CP", "TELEPHONE", "VENDEUR", "DESIGNATION",
  "ETAT", "OBSERVATION", "qte", "SURFACE", "EMPLACEMENT",
];
const NUMBER_FIELDS = [
  "TAUX TVA", "COMISSION SOLO", "MONTANT TTC", "MONTANT HT", "MONTANT ANNULE",
  "CA MENSUEL", "Barème COM", "Montant commissions en €",
];
const DATE_FIELDS = ["DATE DE VENTE", "PREVISION CHANTIER", "DATE PIT", "DATE TRAVAUX"];

export const toNumber = (v) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const n = Number(String(v).replace(/[%€\s ]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const toDate = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? undefined : d;
};

const MAX_STRING = 2000;

/**
 * @returns {{ data: object, errors: string[] }}
 */
export function sanitizeVente(body = {}) {
  const data = {};
  const errors = [];
  if (!body || typeof body !== "object") return { data, errors: ["Corps de requête invalide"] };

  for (const key of STRING_FIELDS) {
    if (!(key in body)) continue;
    const v = body[key];
    if (v === null || v === undefined) { data[key] = ""; continue; }
    if (typeof v === "object") { errors.push(`${key} invalide`); continue; }
    data[key] = String(v).trim().slice(0, MAX_STRING);
  }

  for (const key of NUMBER_FIELDS) {
    if (!(key in body)) continue;
    const n = toNumber(body[key]);
    if (n === null && body[key] !== "" && body[key] !== null && body[key] !== undefined) {
      errors.push(`${key} doit être un nombre`);
      continue;
    }
    data[key] = n;
  }

  for (const key of DATE_FIELDS) {
    if (!(key in body)) continue;
    const d = toDate(body[key]);
    if (d === undefined) { errors.push(`${key} doit être une date valide`); continue; }
    data[key] = d;
  }

  if ("payments" in body) {
    if (!Array.isArray(body.payments)) {
      errors.push("payments doit être une liste");
    } else {
      data.payments = [];
      for (const p of body.payments.slice(0, 200)) {
        const montant = toNumber(p?.montant);
        const date = toDate(p?.date);
        if (montant === null || montant < 0 || !date) { errors.push("Paiement invalide"); break; }
        data.payments.push({
          montant,
          date,
          comment: typeof p.comment === "string" ? p.comment.slice(0, 500) : "",
          ...(Number.isFinite(p.id) ? { id: p.id } : {}),
        });
      }
    }
  }

  if ("NUMERO BC" in data && data["NUMERO BC"]) {
    const bc = data["NUMERO BC"].replace(/\s/g, "");
    if (!/^\d{1,6}$/.test(bc)) errors.push("NUMERO BC doit être numérique (1 à 6 chiffres)");
    else data["NUMERO BC"] = bc.padStart(6, "0");
  }
  if ("NOM DU CLIENT" in data && !data["NOM DU CLIENT"]) errors.push("NOM DU CLIENT est requis");
  if ("DATE DE VENTE" in data && !data["DATE DE VENTE"]) errors.push("DATE DE VENTE est requise");

  // Montant HT déduit du TTC si seul le TTC est fourni
  const ttc = data["MONTANT TTC"];
  const taux = data["TAUX TVA"];
  if (Number.isFinite(ttc) && !Number.isFinite(data["MONTANT HT"]) && Number.isFinite(taux)) {
    data["MONTANT HT"] = Math.round((ttc / (1 + taux / 100)) * 100) / 100;
  }

  return { data, errors };
}

// Recalcule la commission à partir du document final (utilisé après un update partiel)
export function computeCommission(vente) {
  const bareme = toNumber(vente?.["Barème COM"]);
  const ht = toNumber(vente?.["MONTANT HT"]) || 0;
  if (bareme === null) return undefined;
  return Math.round(bareme * ht) / 100;
}
