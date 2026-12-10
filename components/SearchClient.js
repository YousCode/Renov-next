"use client";

import React, { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons";
import { Page } from "@/components/ui";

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

// Composant -------------------------------------------------------------
const SearchClient = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Nouveaux états pour la recherche
  const [q, setQ] = useState(""); // recherche globale
  const [field, setField] = useState("NOM DU CLIENT"); // champ sélectionné pour recherche

  // Les ventes viennent de l'URL (?sales=...) : dérivées, pas stockées dans un état
  const { ventes, message } = useMemo(() => {
    const raw = searchParams.get("sales");
    if (!raw) return { ventes: [], message: "Aucune vente correspondante trouvée" };
    try {
      return { ventes: decodeSalesParam(raw), message: "" };
    } catch {
      return { ventes: [], message: "Erreur lors du décodage des données de vente" };
    }
  }, [searchParams]);

  // Filtrage mémoïsé
  const filteredVentes = useMemo(() => {
    const nq = normalizeString(q);
    if (!nq) return ventes;

    return ventes.filter((vente) => {
      const val = normalizeString(get(vente, field, ""));
      return val.includes(nq);
    });
  }, [q, field, ventes]);

  const clientName = ventes[0] ? [get(ventes[0], "CIVILITE", ""), get(ventes[0], "NOM DU CLIENT", ""), get(ventes[0], "prenom", "")].filter((x) => x && x !== "—").join(" ") : "";

  const stateTone = (etat) => {
    const n = normalizeString(etat);
    if (n === "annule") return "bg-[#fdecec] text-[#b42323] ring-[#f3c9c9]";
    if (n === "confirme") return "bg-rh-leaf-soft text-rh-forest ring-[#cfe3c8]";
    if (n === "en attente") return "bg-[#fdf6d8] text-[#7a5d00] ring-[#f1e2a0]";
    return "bg-rh-canvas text-rh-muted ring-rh-line";
  };

  return (
    <Page size="wide">
      <button onClick={() => router.back()} className="rh-btn rh-btn-quiet h-8 px-2 -ml-2 mb-4 text-[13px]">
        <FontAwesomeIcon icon={faArrowLeft} className="w-3 h-3" />
        Retour
      </button>

      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between mb-8">
        <div className="min-w-0">
          <h1 className="rh-title truncate">{clientName || "Ventes du client"}</h1>
          <p className="rh-sub mt-2 rh-num">
            {message ? (
              <span className="text-rh-danger">{message}</span>
            ) : (
              <>
                {filteredVentes.length === ventes.length
                  ? `${ventes.length} vente${ventes.length > 1 ? "s" : ""}`
                  : `${filteredVentes.length} sur ${ventes.length} ventes`}
              </>
            )}
          </p>
        </div>

        {ventes.length > 1 && (
          <div className="flex gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-72">
              <label htmlFor="filter-q" className="sr-only">Filtrer les ventes</label>
              <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-rh-muted pointer-events-none" />
              <input
                id="filter-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filtrer ces ventes"
                className="rh-input pl-9"
              />
            </div>
            <label htmlFor="filter-field" className="sr-only">Champ filtré</label>
            <select id="filter-field" value={field} onChange={(e) => setField(e.target.value)} className="rh-input w-40">
              <option value="NOM DU CLIENT">Nom</option>
              <option value="TELEPHONE">Téléphone</option>
              <option value="ADRESSE DU CLIENT">Adresse</option>
              <option value="DESIGNATION">Désignation</option>
              <option value="VILLE">Ville</option>
            </select>
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filteredVentes.map((vente, index) => {
          const isAnnule = normalizeString(get(vente, "ETAT", "")) === "annule";
          const etat = get(vente, "ETAT", "");
          const rows = [
            ["Civilité", get(vente, "CIVILITE")],
            ["Nom", get(vente, "NOM DU CLIENT")],
            ["Prénom", get(vente, "prenom")],
            ["Téléphone", get(vente, "TELEPHONE")],
            ["Adresse", get(vente, "ADRESSE DU CLIENT")],
            ["Ville", get(vente, "VILLE")],
            ["Code postal", get(vente, "CP")],
            ["Vendeur", get(vente, "VENDEUR")],
            ["Désignation", get(vente, "DESIGNATION")],
            ["Taux TVA", get(vente, "TAUX TVA")],
          ];
          const amounts = [
            ["Montant TTC", fmtMoney(get(vente, "MONTANT TTC "))],
            ["Montant HT", fmtMoney(get(vente, "MONTANT HT"))],
            ["Montant annulé", fmtMoney(get(vente, "MONTANT ANNULE"))],
            ["CA mensuel", fmtMoney(get(vente, "CA MENSUEL"))],
          ];
          return (
            <article
              key={get(vente, "_id", null) ?? index}
              className={`rounded-2xl border bg-white shadow-card overflow-hidden ${isAnnule ? "border-[#f0b4b4] ring-2 ring-[#ff334e]/25" : "border-rh-line/80"}`}
            >
              <header className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b ${isAnnule ? "bg-[#fff1f2] border-[#f6cfd3]" : "bg-rh-leaf-soft/50 border-rh-line/70"}`}>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-rh-ink rh-num">{fmtDate(get(vente, "DATE DE VENTE"))}</p>
                  <p className="text-[12px] text-rh-muted rh-num truncate">Bon de commande {get(vente, "NUMERO BC")}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold ring-1 shrink-0 ${stateTone(etat)}`}>
                  {isAnnule && (
                    <span className="relative flex w-2 h-2">
                      <span className="absolute inset-0 rounded-full bg-[#ff334e] animate-ping opacity-75" />
                      <span className="relative w-2 h-2 rounded-full bg-[#ff334e]" />
                    </span>
                  )}
                  {etat || "Sans état"}
                </span>
              </header>

              <dl className="grid grid-cols-2 gap-px bg-rh-line/60 border-b border-rh-line/60">
                {amounts.map(([label, val]) => (
                  <div key={label} className="bg-white px-5 py-3">
                    <dt className="text-[12px] text-rh-muted">{label}</dt>
                    <dd className={`text-[15px] font-semibold rh-num mt-0.5 ${label === "Montant TTC" ? "text-rh-forest" : "text-rh-ink"}`}>{val}</dd>
                  </div>
                ))}
              </dl>

              <dl className="px-5 py-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
                {rows.map(([label, val]) => (
                  <div key={label} className="contents">
                    <dt className="text-rh-muted">{label}</dt>
                    <dd className="text-rh-ink break-words">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            </article>
          );
        })}
      </div>

      {!message && filteredVentes.length === 0 && ventes.length > 0 && (
        <p className="text-sm text-rh-muted text-center py-12">Aucune vente ne correspond à ce filtre.</p>
      )}
    </Page>
  );
};

export default SearchClient;
