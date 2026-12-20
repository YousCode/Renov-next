import { createHash } from "crypto";

// Gestion des comptes (créer, modifier, changer de rôle, supprimer) : réservée aux titulaires du CRM,
// et seulement s'ils ont le rôle administrateur. Côté serveur uniquement : l'écran reçoit « canManage ».
// Le dépôt est public, les emails sont donc gardés sous forme d'empreinte. Pour en ajouter un :
//   node -e 'console.log(require("crypto").createHash("sha256").update("email@en.minuscules").digest("hex"))'
// L'email doit être identique à celui du compte, majuscules comprises : un ancien compte
// « Renovehabitat.direction@gmail.com » (avec R majuscule) ne doit pas hériter des droits.
const TITULAIRES = [
  "b06eee9f10a06d7642257ce36272efbb2f741f275646b804733efa5c7c45f841",
  "141d003a49ebd05c7c38246b48416231f9386507e5b49e5ff557a4327474f1e6",
  "17a315ffe9bf49edb4234c5df41344c3a4de32c6fd81182efd56d5395c98c8d3",
  "4a55b908febdb4b5da9bbeacbd6daea0f6a79797f28033b76001fa347728162d",
];

const fingerprint = (email) => createHash("sha256").update(String(email || "").trim()).digest("hex");

export const canManageAccounts = (user) => user?.role === "admin" && TITULAIRES.includes(fingerprint(user.email));
