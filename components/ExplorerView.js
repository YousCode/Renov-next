"use client";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMagnifyingGlass, faTableList, faChevronRight, faXmark } from "@fortawesome/free-solid-svg-icons";
import { initials, Spinner } from "@/components/ui";

const FILTERS = [
  { value: "nom", label: "Nom", placeholder: "Nom du client (début du nom)" },
  { value: "phone", label: "Téléphone", placeholder: "Numéro de téléphone" },
  { value: "adresse", label: "Adresse", placeholder: "Rue, numéro…" },
  { value: "designation", label: "Désignation", placeholder: "Type de travaux" },
  { value: "ville", label: "Ville / CP", placeholder: "Ville ou code postal" },
];

// utils
const norm = (v) =>
  (v ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const safe = (obj, key) => (obj && obj[key] != null ? String(obj[key]) : "");

const ExplorerView = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchFilter, setSearchFilter] = useState("nom"); // nom | phone | adresse | designation | ville
  const router = useRouter();

  const user = useSelector((state) => state.Auth.user);

  const debounceRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    },
    [],
  );

  const runSearch = async (raw, filter = searchFilter) => {
    const term = norm(raw);
    if (!term) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setIsSearching(true);
    try {
      const response = await fetch(`/api/ventes/search?q=${encodeURIComponent(raw)}`, {
        signal: ctrl.signal,
      });
      if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
      const data = await response.json();

      if (!data.success) {
        setSearchResults([]);
        return;
      }

      // 1) Filtrage côté client selon le champ choisi
      const filtered = data.data.filter((item) => {
        const nom = norm(safe(item, "NOM DU CLIENT"));
        const phone = safe(item, "TELEPHONE"); // on ne normalise pas pour garder les chiffres
        const adresse = norm(safe(item, "ADRESSE DU CLIENT"));
        const designation = norm(safe(item, "DESIGNATION"));
        const ville = norm(safe(item, "VILLE"));
        const cp = norm(safe(item, "CP"));

        switch (filter) {
          case "nom":
            return nom.startsWith(term);
          case "phone":
            return phone.includes(raw); // garder la saisie brute pour les chiffres/espace
          case "adresse":
            return adresse.includes(term);
          case "designation":
            return designation.includes(term);
          case "ville":
            // on cherche sur ville OU code postal
            return ville.includes(term) || cp.includes(term);
          default:
            return false;
        }
      });

      // 2) Regrouper les résultats par client (déduplication)
      const map = new Map();
      for (const sale of filtered) {
        const name = safe(sale, "NOM DU CLIENT");
        const phone = safe(sale, "TELEPHONE");
        const address = safe(sale, "ADRESSE DU CLIENT");
        const designation = safe(sale, "DESIGNATION");
        const city = safe(sale, "VILLE");
        const cp = safe(sale, "CP");
        const key = `${name}|${phone}|${address}|${city}|${cp}`;

        if (!map.has(key)) {
          map.set(key, {
            name,
            phone,
            address,
            designation,
            city,
            cp,
            sales: [sale],
          });
        } else {
          map.get(key).sales.push(sale);
        }
      }

      const uniqueResults = Array.from(map.values());

      // 3) Filtre final sur l’aperçu (utile si l’API renvoie large)
      const finalResults = uniqueResults.filter((result) => {
        switch (filter) {
          case "nom":
            return norm(result.name).startsWith(term);
          case "phone":
            return result.phone.includes(raw);
          case "adresse":
            return norm(result.address).includes(term);
          case "designation":
            return norm(result.designation).includes(term);
          case "ville":
            return norm(result.city).includes(term) || norm(result.cp).includes(term);
          default:
            return false;
        }
      });

      setSearchResults(finalResults);
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Search error:", error);
        setSearchResults([]);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleInputChange = (e) => {
    const raw = e.target.value;
    setSearchTerm(raw);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!raw.trim()) {
      if (abortRef.current) abortRef.current.abort();
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    debounceRef.current = setTimeout(() => runSearch(raw), 250);
  };

  const handleSelectSale = (sales) => {
    const query = new URLSearchParams({ sales: JSON.stringify(sales) }).toString();
    router.push(`/search-client?${query}`);
  };

  const handleViewAllSales = () => {
    router.push("/all-sales");
  };

  // Changer de critère relance la recherche en cours
  const selectFilter = (value) => {
    setSearchFilter(value);
    if (searchTerm.trim()) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      runSearch(searchTerm, value);
    }
  };

  const clear = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
    setSearchTerm("");
    setSearchResults([]);
    setIsSearching(false);
  };

  const current = FILTERS.find((f) => f.value === searchFilter) || FILTERS[0];
  const hasTerm = searchTerm.trim().length > 0;

  return (
    <div>
      {/* Bandeau de recherche */}
      <section className="relative overflow-hidden bg-rh-forest">
        <img alt="" src="/explore-bg.jpg" className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-b from-rh-forest/70 to-rh-forest" />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-12">
          <div className="flex items-end justify-between gap-4 mb-6">
            <h1 className="font-display text-white text-[clamp(2rem,1.4rem+2vw,2.75rem)] leading-none">Rechercher un client</h1>
            <button onClick={handleViewAllSales} className="rh-btn h-9 px-3 bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15 shrink-0">
              <FontAwesomeIcon icon={faTableList} className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Toutes les ventes</span>
              <span className="sm:hidden">Ventes</span>
            </button>
          </div>

          <div className="relative">
            <label htmlFor="client-search" className="sr-only">Rechercher par {current.label.toLowerCase()}</label>
            <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-rh-muted pointer-events-none" />
            <input
              id="client-search"
              type="text"
              value={searchTerm}
              onChange={handleInputChange}
              autoFocus
              autoComplete="off"
              inputMode={searchFilter === "phone" ? "tel" : "search"}
              className="w-full h-14 pl-11 pr-12 rounded-2xl bg-white text-rh-ink text-base placeholder:text-rh-muted/70 shadow-pop focus:outline-none focus:ring-4 focus:ring-rh-leaf/40"
              placeholder={current.placeholder}
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
              {isSearching ? (
                <Spinner className="w-5 h-5 mr-1" />
              ) : hasTerm ? (
                <button onClick={clear} aria-label="Effacer la recherche" className="w-8 h-8 grid place-items-center rounded-lg text-rh-muted hover:text-rh-ink hover:bg-rh-canvas rh-focus">
                  <FontAwesomeIcon icon={faXmark} className="w-4 h-4" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Critère de recherche">
            {FILTERS.map((f) => {
              const on = f.value === searchFilter;
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => selectFilter(f.value)}
                  className={`h-8 px-3 rounded-full text-[13px] font-medium transition-colors rh-focus ${
                    on ? "bg-white text-rh-forest" : "text-white/75 ring-1 ring-white/20 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Résultats */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8" aria-live="polite">
        {!hasTerm && (
          <p className="text-sm text-rh-muted text-center py-10">
            Saisissez quelques lettres pour retrouver un client et l&apos;historique de ses ventes.
          </p>
        )}

        {hasTerm && !isSearching && searchResults.length === 0 && (
          <div className="text-center py-10">
            <p className="text-[15px] font-semibold text-rh-ink">Aucun client trouvé</p>
            <p className="text-sm text-rh-muted mt-1">Vérifiez l&apos;orthographe ou changez de critère de recherche.</p>
          </div>
        )}

        {searchResults.length > 0 && (
          <>
            <p className="text-[13px] text-rh-muted mb-3 rh-num">
              {searchResults.length} client{searchResults.length > 1 ? "s" : ""}
            </p>
            <ul className="rh-card divide-y divide-rh-line/70 overflow-hidden">
              {searchResults.map((result, index) => (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => handleSelectSale(result.sales)}
                    className="group w-full text-left flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-rh-canvas transition-colors focus-visible:outline-none focus-visible:bg-rh-canvas"
                  >
                    <span className="w-10 h-10 shrink-0 rounded-full bg-rh-leaf-soft text-rh-forest grid place-items-center text-[13px] font-semibold">
                      {initials(result.name)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-[15px] font-semibold text-rh-ink truncate">{result.name || "Sans nom"}</span>
                        {result.phone && <span className="text-[13px] text-rh-muted rh-num shrink-0">{result.phone}</span>}
                      </span>
                      <span className="block text-[13px] text-rh-muted truncate mt-0.5">
                        {[result.address, result.city && `${result.city}${result.cp ? ` (${result.cp})` : ""}`].filter(Boolean).join(", ")}
                      </span>
                    </span>
                    <span className="hidden sm:flex flex-col items-end gap-1 shrink-0 max-w-[40%]">
                      {result.designation && (
                        <span className="px-2 py-0.5 rounded-md bg-rh-canvas text-[12px] text-rh-ink/80 truncate max-w-full">{result.designation}</span>
                      )}
                      <span className="text-[12px] text-rh-muted rh-num">
                        {result.sales.length} vente{result.sales.length > 1 ? "s" : ""}
                      </span>
                    </span>
                    <FontAwesomeIcon icon={faChevronRight} className="w-3 h-3 text-rh-muted/50 group-hover:text-rh-forest transition-colors" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
};

export default ExplorerView;
