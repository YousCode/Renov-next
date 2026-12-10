// Outils communs au planning et à l'accueil (côté navigateur).
// Les rendez-vous sont enregistrés en « heure murale » UTC (le planning du jour
// affiche l'heure avec timeZone UTC) : on calcule tout en UTC pour rester aligné.

export const JOURS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
export const JOURS_LONGS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// États du planning : couleur de pastille (variables du thème)
export const ETATS = {
  DV: { label: "DV", color: "var(--ok)" },
  DNV: { label: "DNV", color: "var(--bad)" },
  ND: { label: "ND", color: "var(--fg-3)" },
  "EN ATTENTE": { label: "En attente", color: "var(--warn)" },
};

export const etatKey = (v) => String(v || "").trim().toUpperCase();

export function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseDay(str) {
  const d = new Date(`${str}T00:00:00.000Z`);
  return isNaN(d.getTime()) ? null : d;
}

export const iso = (d) => d.toISOString().split("T")[0];

export function addDays(d, n) {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

/** Lundi de la semaine qui contient d */
export function mondayOf(d) {
  return addDays(d, -((d.getUTCDay() + 6) % 7));
}

/** Numéro de semaine ISO */
export function weekNumber(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - firstThursday) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

export const heure = (v) =>
  new Date(v).toLocaleTimeString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });

export const euros = (n) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n || 0);

export const dayKey = (sale) => (sale?.["DATE DE VENTE"] ? iso(new Date(sale["DATE DE VENTE"])) : null);

export const byTime = (a, b) => new Date(a["DATE DE VENTE"]) - new Date(b["DATE DE VENTE"]);

/** Compteurs d'une liste de rendez-vous */
export function countStates(sales) {
  const s = { total: sales.length, DV: 0, DNV: 0, ND: 0, attente: 0, ca: 0 };
  for (const v of sales) {
    const k = etatKey(v["ETAT"]);
    if (k === "DV") {
      s.DV++;
      s.ca += Number(v["MONTANT TTC"]) || 0;
    } else if (k === "DNV") s.DNV++;
    else if (k === "ND") s.ND++;
    else s.attente++;
  }
  return s;
}

/** Rendez-vous d'une période [from, to[ (dates YYYY-MM-DD) */
export async function fetchSales(from, to) {
  const r = await fetch(`/api/ventes?from=${from}&to=${to}`, { credentials: "include" });
  if (!r.ok) throw new Error(r.status === 401 ? "Session expirée, reconnectez-vous." : "Chargement impossible.");
  const d = await r.json();
  return d.data || [];
}
