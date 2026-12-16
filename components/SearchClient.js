"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Chip, Empty, ErrorNote, Page, SearchInput } from "@/components/adat/ui";

// Utilitaires -----------------------------------------------------------
const normalizeString = (str) => {
  if (str === null || str === undefined || str === "") return "";
  return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
};

const fmtDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  return isNaN(d) ? String(value) : d.toLocaleDateString("fr-FR");
};

const fmtMoney = (value) => {
  if (value === null || value === undefined) return "—";
  const cleaned = String(value).replace(/\s/g, "").replace(",", ".");
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) return String(value);
  try {
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(num);
  } catch {
    return num.toFixed(2) + " €";
  }
};

const decodeSalesParam = (raw) => {
  const attempts = [
    () => JSON.parse(raw),
    () => JSON.parse(decodeURIComponent(raw)),
    () => JSON.parse(decodeURIComponent(decodeURIComponent(raw))),
    () => JSON.parse(atob(raw)), // base64 fallback
  ];
  for (const attempt of attempts) {
    try {
      const data = attempt();
      if (Array.isArray(data)) return data;
      if (data && typeof data === "object") return [data];
    } catch {
      // ignore
    }
  }
  throw new Error("decode-failed");
};

const get = (obj, key, fallback = "—") =>
  obj && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] ?? fallback : fallback;

const FIELDS = [
  ["NOM DU CLIENT", "Nom"],
  ["TELEPHONE", "Téléphone"],
  ["ADRESSE DU CLIENT", "Adresse"],
  ["DESIGNATION", "Désignation"],
  ["VILLE", "Ville"],
];

// Les 17 informations d'une fiche, dans l'ordre d'affichage. Troisième valeur : montant clé, mis en évidence.
const details = (vente) => [
  ["Date de vente", fmtDate(get(vente, "DATE DE VENTE"))],
  ["Civilité", get(vente, "CIVILITE")],
  ["Nom du client", get(vente, "NOM DU CLIENT")],
  ["Prénom", get(vente, "prenom")],
  ["Numéro BC", get(vente, "NUMERO BC")],
  ["Adresse du client", get(vente, "ADRESSE DU CLIENT")],
  ["Ville", get(vente, "VILLE")],
  ["Code postal", get(vente, "CP")],
  ["Téléphone", get(vente, "TELEPHONE")],
  ["Vendeur", get(vente, "VENDEUR")],
  ["Désignation", get(vente, "DESIGNATION")],
  ["Taux TVA", get(vente, "TAUX TVA")],
  // Anciennes données : la clé portait une espace finale
  ["Montant TTC", fmtMoney(get(vente, "MONTANT TTC", get(vente, "MONTANT TTC "))), true],
  ["Montant HT", fmtMoney(get(vente, "MONTANT HT")), true],
  ["Montant annulé", fmtMoney(get(vente, "MONTANT ANNULE")), true],
  ["CA mensuel", fmtMoney(get(vente, "CA MENSUEL")), true],
  ["État", get(vente, "ETAT")],
];

function ClientCard({ vente }) {
  const etat = get(vente, "ETAT", "");
  return (
    <Card
      title={get(vente, "NOM DU CLIENT", "") || "Client sans nom"}
      action={etat && <Chip tone={normalizeString(etat) === "annule" ? "bad" : undefined}>{etat}</Chip>}
    >
      <dl className="adat-dl">
        {details(vente).map(([label, value, key]) => (
          <React.Fragment key={label}>
            <dt>{label}</dt>
            <dd>{key ? <strong>{value}</strong> : value === "" ? "—" : value}</dd>
          </React.Fragment>
        ))}
      </dl>
    </Card>
  );
}

// Composant -------------------------------------------------------------
const SearchClient = () => {
  const searchParams = useSearchParams();

  // Nouveaux états pour la recherche
  const [q, setQ] = useState(""); // recherche globale
  const [field, setField] = useState("NOM DU CLIENT"); // champ sélectionné pour recherche

  // Les ventes viennent de l'URL (?sales=...) : dérivées, pas stockées dans un état
  const { ventes, message } = useMemo(() => {
    const raw = searchParams.get("sales");
    if (!raw) return { ventes: [], message: "" };
    try {
      return { ventes: decodeSalesParam(raw), message: "" };
    } catch {
      return { ventes: [], message: "Erreur lors du décodage des données de vente" };
    }
  }, [searchParams]);

  const fieldLabel = FIELDS.find(([key]) => key === field)[1];

  // Filtrage mémoïsé
  const filteredVentes = useMemo(() => {
    const nq = normalizeString(q);
    if (!nq) return ventes;

    return ventes.filter((vente) => {
      const val = normalizeString(get(vente, field, ""));
      return val.includes(nq);
    });
  }, [q, field, ventes]);

  let body;
  if (message) body = <ErrorNote>{message}</ErrorNote>;
  else if (!ventes.length) body = <Card><Empty title="Aucune vente correspondante trouvée" /></Card>;
  else if (!filteredVentes.length) body = <Card><Empty title="Aucune fiche trouvée">Modifiez la recherche ou le champ choisi.</Empty></Card>;
  else body = (
    <div className="adat-grid two" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(360px, 100%), 1fr))" }}>
      {filteredVentes.map((vente, index) => (
        <ClientCard key={get(vente, "_id", null) ?? index} vente={vente} />
      ))}
    </div>
  );

  return (
    <Page
      title="Fiches clients"
      back
      width={ventes.length > 1 ? undefined : "narrow"}
      sub={!ventes.length ? undefined : `Résultats : ${filteredVentes.length} / ${ventes.length}`}
    >
      <div className="adat-stack">
        <Card>
          <div className="flex flex-wrap gap-2">
            <SearchInput
              style={{ flex: "1 1 240px" }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Rechercher par ${fieldLabel.toLowerCase()}`}
              aria-label={`Rechercher par ${fieldLabel.toLowerCase()}`}
            />
            <select
              value={field}
              onChange={(e) => setField(e.target.value)}
              className="adat-inp"
              style={{ flex: "0 1 170px" }}
              aria-label="Champ de recherche"
            >
              {FIELDS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </Card>
        {body}
      </div>
    </Page>
  );
};

export default SearchClient;
