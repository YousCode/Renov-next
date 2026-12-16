"use client";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Chip, Empty, ErrorNote, Loading, Page, SearchInput, Segmented } from "@/components/adat/ui";

// utils
const norm = (v) =>
  (v ?? "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const safe = (obj, key) => (obj && obj[key] != null ? String(obj[key]) : "");

const FILTERS = [
  ["nom", "Nom"],
  ["phone", "Téléphone"],
  ["adresse", "Adresse"],
  ["designation", "Désignation"],
  ["ville", "Ville / CP"],
];

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

const ExplorerView = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [searchFilter, setSearchFilter] = useState("nom"); // nom | phone | adresse | designation | ville
  const router = useRouter();

  const debounceRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    },
    [],
  );

  // Le champ est passé explicitement : au changement de champ, l'état n'est pas encore à jour ici.
  const runSearch = async (raw, filter) => {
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
    setFailed(false);
    try {
      const response = await fetch(`/api/ventes/search?q=${encodeURIComponent(raw)}`, {
        signal: ctrl.signal,
      });
      if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
      const data = await response.json();

      if (!data.success) {
        setFailed(true);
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
        setFailed(true);
        setSearchResults([]);
      }
    } finally {
      // Une recherche remplacée par une plus récente ne doit pas annoncer la fin de celle-ci
      if (abortRef.current === ctrl) setIsSearching(false);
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
      setFailed(false);
      return;
    }
    setIsSearching(true);
    debounceRef.current = setTimeout(() => runSearch(raw, searchFilter), 250);
  };

  const handleFilterChange = (filter) => {
    setSearchFilter(filter);
    if (!searchTerm.trim()) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    runSearch(searchTerm, filter);
  };

  const handleSelectSale = (sales) => {
    const query = new URLSearchParams({ sales: JSON.stringify(sales) }).toString();
    router.push(`/search-client?${query}`);
  };

  const handleViewAllSales = () => {
    router.push("/all-sales");
  };

  const label = FILTERS.find(([key]) => key === searchFilter)[1];
  const filterLabel = label[0].toLowerCase() + label.slice(1); // « ville / CP » garde ses majuscules

  let body;
  if (searchResults.length > 0) body = (
    <Card
      title={plural(searchResults.length, "client")}
      action={isSearching && <span className="adat-mute" role="status">Recherche en cours…</span>}
    >
      <ul className="adat-list">
        {searchResults.map((result, index) => (
          <li key={index}>
            <button type="button" className="adat-li" onClick={() => handleSelectSale(result.sales)}>
              <span className="t">
                <b>{result.name}</b>
                <small>
                  {[result.phone, result.address, result.city && `${result.city}${result.cp ? ` (${result.cp})` : ""}`]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                {result.designation && <small>{result.designation}</small>}
              </span>
              <Chip>{plural(result.sales.length, "vente")}</Chip>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
  else if (isSearching) body = <Card><Loading>Recherche en cours…</Loading></Card>;
  else if (failed) body = <ErrorNote>La recherche n&apos;a pas abouti. Vérifiez la connexion puis réessayez.</ErrorNote>;
  else if (searchTerm.trim()) body = (
    <Card><Empty title="Aucun client trouvé">Vérifiez la saisie ou cherchez dans un autre champ.</Empty></Card>
  );
  else body = (
    <Card><Empty title="Retrouvez un client">Choisissez un champ, puis commencez à taper.</Empty></Card>
  );

  return (
    <Page
      width="narrow"
      title="Chercher un client"
      actions={<Button icon="sales" onClick={handleViewAllSales}>Toutes les ventes</Button>}
    >
      <div className="adat-stack">
        <Card>
          <div className="adat-stack">
            <SearchInput
              value={searchTerm}
              onChange={handleInputChange}
              placeholder={`Rechercher par ${filterLabel}`}
              aria-label={`Rechercher par ${filterLabel}`}
            />
            <div>
              <Segmented label="Champ de recherche" value={searchFilter} onChange={handleFilterChange} options={FILTERS} />
            </div>
          </div>
        </Card>
        {body}
      </div>
    </Page>
  );
};

export default ExplorerView;
