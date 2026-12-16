// Gestion des comptes (créer, modifier, changer de rôle, supprimer) : réservée aux titulaires du CRM,
// et seulement s'ils ont le rôle administrateur. Même règle côté serveur et côté écran.
const EMAILS = ["renovhabitat@gmail.com"];
const NAMES = [["damien", "rigonesi"]]; // reconnu dans les deux sens (prénom nom, nom prénom)

export const TITULAIRES = "Damien Rigonesi et renovhabitat@gmail.com";

const words = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[\s-]+/).filter(Boolean).sort().join(" ");

export const isTitulaireName = (name) => NAMES.some((n) => words(n.join(" ")) === words(name));

export const canManageAccounts = (user) =>
  user?.role === "admin" && (EMAILS.includes(String(user.email || "").trim().toLowerCase()) || isTitulaireName(user.name));
