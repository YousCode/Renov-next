"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Navbar";
import { Page, PageHeader, EtatChip } from "@/components/ui";
import { todayLocal, parseDay, addDays, iso, fetchSales } from "@/lib/planning";

const norm = (v) =>
  (v ?? "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const fmtTel = (v) => digits(v).replace(/(\d{2})(?=\d)/g, "$1 ");
const fmtDate = (v) => {
  const d = new Date(v);
  return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

/** Regroupe des ventes par client (même nom + même téléphone) */
function groupClients(sales) {
  const map = new Map();
  for (const s of sales) {
    const name = String(s["NOM DU CLIENT"] || "").trim();
    if (!name) continue;
    const key = `${norm(name)}|${digits(s["TELEPHONE"])}`;
    const c = map.get(key) || {
      key, name, prenom: s["prenom"] || "", tel: s["TELEPHONE"] || "",
      ville: s["VILLE"] || "", cp: s["CP"] || "", adresse: s["ADRESSE DU CLIENT"] || "",
      sales: [],
    };
    c.sales.push(s);
    map.set(key, c);
  }
  return [...map.values()].map((c) => {
    c.sales.sort((a, b) => new Date(b["DATE DE VENTE"]) - new Date(a["DATE DE VENTE"]));
    c.last = c.sales[0];
    return c;
  });
}

const clientHref = (c) => {
  const p = new URLSearchParams({ nom: c.name });
  if (digits(c.tel)) p.set("tel", digits(c.tel));
  return `/search-client?${p}`;
};

function ClientRow({ c }) {
  const nom = [c.name, c.prenom].filter(Boolean).join(" ");
  return (
    <li>
      <Link href={clientHref(c)} className="flex items-center gap-4 px-4 py-3.5 hover:bg-soft transition-colors">
        <span className="w-10 h-11 shrink-0 rounded-t-[20px] rounded-b-md border border-line grid place-items-center font-display text-lg text-accent">
          {nom.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate">{nom}</span>
          <span className="block text-[12.5px] text-ink-3 truncate">
            {[fmtTel(c.tel), [c.cp, c.ville].filter(Boolean).join(" "), c.last?.["DESIGNATION"]].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="hidden sm:flex flex-col items-end gap-1 shrink-0">
          <EtatChip etat={c.last?.["ETAT"]} />
          <span className="text-[11.5px] text-ink-3">
            {c.sales.length > 1 ? `${c.sales.length} ventes · ` : ""}{fmtDate(c.last?.["DATE DE VENTE"])}
          </span>
        </span>
        <span className="text-ink-3">→</span>
      </Link>
    </li>
  );
}

export default function ExplorerView() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState({ q: "", sales: [], loading: false });
  const [recent, setRecent] = useState({ loaded: false, sales: [] });
  const [now] = useState(() => Date.now());
  const debounceRef = useRef(null);
  const abortRef = useRef(null);
  const inputRef = useRef(null);

  // Clients récents : rendez-vous des 15 derniers jours et des 15 prochains
  useEffect(() => {
    const today = parseDay(todayLocal());
    fetchSales(iso(addDays(today, -15)), iso(addDays(today, 16)))
      .then((sales) => setRecent({ loaded: true, sales }))
      .catch(() => setRecent({ loaded: true, sales: [] }));
    return () => {
      clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  // « / » place le curseur dans la recherche
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const search = async (raw) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const r = await fetch(`/api/ventes/search?q=${encodeURIComponent(raw)}`, { signal: ctrl.signal });
      const d = r.ok ? await r.json() : { data: [] };
      setResults({ q: raw, sales: d.data || [], loading: false });
    } catch (e) {
      if (e.name !== "AbortError") setResults({ q: raw, sales: [], loading: false });
    }
  };

  const onChange = (e) => {
    const raw = e.target.value;
    setQ(raw);
    clearTimeout(debounceRef.current);
    if (!raw.trim()) {
      abortRef.current?.abort();
      setResults({ q: "", sales: [], loading: false });
      return;
    }
    setResults((r) => ({ ...r, loading: true }));
    debounceRef.current = setTimeout(() => search(raw.trim()), 250);
  };

  const searching = Boolean(q.trim());
  const clients = useMemo(() => groupClients(searching ? results.sales : recent.sales), [searching, results.sales, recent.sales]);
  // Récents : du plus proche d'aujourd'hui au plus lointain
  const shown = useMemo(() => {
    if (searching) return clients;
    return [...clients].sort(
      (a, b) => Math.abs(new Date(a.last["DATE DE VENTE"]) - now) - Math.abs(new Date(b.last["DATE DE VENTE"]) - now)
    );
  }, [clients, searching, now]);

  const loading = searching ? results.loading : !recent.loaded;

  return (
    <Page>
      <PageHeader eyebrow="Clients" title={<>Vos <em>clients</em>.</>} sub="Nom, téléphone, ville, numéro de BC, travaux ou vendeur.">
        <Link href="/all-sales" className="btn">Toutes les ventes</Link>
      </PageHeader>

      <div className="relative mb-5">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-3 pointer-events-none">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="w-5 h-5" aria-hidden="true">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={onChange}
          autoFocus
          placeholder="Chercher un client…"
          className="field !min-h-[54px] !pl-12 !text-[16px] !rounded-xl"
          aria-label="Chercher un client"
        />
      </div>

      <section className="panel overflow-hidden">
        <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
          <h2 className="font-display text-[20px]">{searching ? "Résultats" : "Clients récents"}</h2>
          <span className="text-[12px] text-ink-3">
            {loading ? "Recherche…" : `${shown.length} client${shown.length > 1 ? "s" : ""}`}
          </span>
        </div>
        {loading && shown.length === 0 ? (
          <div className="px-4 pb-4 space-y-2">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-soft animate-pulse" />)}
          </div>
        ) : shown.length === 0 ? (
          <p className="px-4 pb-8 pt-4 text-center text-ink-3">
            {searching ? "Aucun client ne correspond." : "Aucun rendez-vous ces 15 derniers jours."}
          </p>
        ) : (
          <ul className="divide-y divide-line-2 border-t border-line-2">
            {shown.map((c) => <ClientRow key={c.key} c={c} />)}
          </ul>
        )}
      </section>

      {!searching && (
        <p className="mt-4 text-[12.5px] text-ink-3 flex items-center gap-2">
          <Icon name="planning" className="w-4 h-4" />
          Clients des rendez-vous des 15 derniers et 15 prochains jours.
        </p>
      )}
    </Page>
  );
}
