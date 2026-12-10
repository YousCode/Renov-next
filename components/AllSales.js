"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { Page, PageHeader, Kpi, EtatChip } from "@/components/ui";
import { euros, etatKey } from "@/lib/planning";

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const PAGE = 200;

const norm = (v) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const n = (v) => {
  const x = Number(String(v ?? "").replace(/[%€\s ]/g, "").replace(",", "."));
  return Number.isFinite(x) ? x : 0;
};
// anciens enregistrements : champ « MONTANT TTC » parfois suivi d'une espace
const ttcOf = (s) => n(s["MONTANT TTC"] ?? s["MONTANT TTC "]);
const htOf = (s) => {
  const ht = n(s["MONTANT HT"]);
  if (ht) return ht;
  const tva = n(s["TAUX TVA"]);
  return ttcOf(s) && tva ? Math.round((ttcOf(s) / (1 + tva / 100)) * 100) / 100 : 0;
};
const comOf = (s) => n(s["Montant commissions en €"]);
const paidOf = (s) => (s.payments || []).reduce((t, p) => t + n(p.montant), 0);
const isCancelled = (s) => ["ANNULE", "ANNULÉ"].includes(etatKey(s["ETAT"]));
const fmtDay = (v) => {
  const d = new Date(v);
  return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" });
};

const COLS = [
  { key: "date", label: "Date", get: (s) => new Date(s["DATE DE VENTE"]).getTime() || 0 },
  { key: "client", label: "Client", get: (s) => norm(s["NOM DU CLIENT"]) },
  { key: "ville", label: "Ville", get: (s) => norm(s["VILLE"]), hide: "hidden lg:table-cell" },
  { key: "vendeur", label: "Vendeur", get: (s) => norm(s["VENDEUR"]), hide: "hidden md:table-cell" },
  { key: "bc", label: "BC", get: (s) => norm(s["NUMERO BC"]), hide: "hidden xl:table-cell" },
  { key: "travaux", label: "Travaux", get: (s) => norm(s["DESIGNATION"]), hide: "hidden lg:table-cell" },
  { key: "etat", label: "État", get: (s) => etatKey(s["ETAT"]) },
  { key: "ttc", label: "TTC", get: ttcOf, num: true },
  { key: "ht", label: "HT", get: htOf, num: true, hide: "hidden md:table-cell" },
  { key: "com", label: "Commission", get: comOf, num: true, hide: "hidden xl:table-cell" },
  { key: "paid", label: "Payé", get: (s) => (ttcOf(s) ? paidOf(s) / ttcOf(s) : 0), num: true, hide: "hidden md:table-cell" },
];

function csvOf(rows) {
  const head = ["Date", "Heure", "Civilité", "Nom", "Prénom", "Téléphone", "Adresse", "CP", "Ville", "Vendeur", "BC", "Désignation", "État", "TVA %", "TTC", "HT", "Commission", "Payé", "Observation"];
  const esc = (v) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const dec = (x) => (x ? String(x).replace(".", ",") : "");
  const lines = rows.map((s) => {
    const d = new Date(s["DATE DE VENTE"]);
    return [
      isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { timeZone: "UTC" }),
      isNaN(d) ? "" : d.toISOString().slice(11, 16),
      s["CIVILITE"], s["NOM DU CLIENT"], s["prenom"], s["TELEPHONE"], s["ADRESSE DU CLIENT"], s["CP"], s["VILLE"],
      s["VENDEUR"], s["NUMERO BC"], s["DESIGNATION"], s["ETAT"], dec(s["TAUX TVA"]),
      dec(ttcOf(s)), dec(htOf(s)), dec(comOf(s)), dec(paidOf(s)), s["OBSERVATION"],
    ].map(esc).join(";");
  });
  return "﻿" + [head.join(";"), ...lines].join("\r\n");
}

export default function AllSales() {
  const router = useRouter();
  const [now] = useState(() => new Date());
  const [period, setPeriod] = useState({ all: false, month: now.getMonth(), year: now.getFullYear() });
  const [state, setState] = useState({ key: null, sales: [], error: null });
  const [q, setQ] = useState("");
  const [etat, setEtat] = useState("");
  const [sort, setSort] = useState({ key: "date", dir: -1 });
  const [limit, setLimit] = useState(PAGE);

  const reqKey = period.all ? "all" : `${period.year}-${period.month}`;

  useEffect(() => {
    const ctrl = new AbortController();
    const url = period.all ? "/api/ventes" : `/api/ventes?month=${period.month}&year=${period.year}`;
    fetch(url, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Session expirée, reconnectez-vous." : "Chargement impossible.");
        return r.json();
      })
      .then((d) => setState({ key: reqKey, sales: d.data || [], error: null }))
      .catch((e) => e.name !== "AbortError" && setState({ key: reqKey, sales: [], error: e.message }));
    return () => ctrl.abort();
  }, [period, reqKey]);

  const loading = state.key !== reqKey;

  const rows = useMemo(() => {
    const t = norm(q.trim());
    const col = COLS.find((c) => c.key === sort.key) || COLS[0];
    return state.sales
      .filter((s) => !etat || etatKey(s["ETAT"]) === etat)
      .filter((s) => !t || ["NOM DU CLIENT", "prenom", "TELEPHONE", "ADRESSE DU CLIENT", "VILLE", "CP", "VENDEUR", "DESIGNATION", "NUMERO BC"].some((k) => norm(s[k]).includes(t)))
      .sort((a, b) => {
        const A = col.get(a), B = col.get(b);
        return (A < B ? -1 : A > B ? 1 : 0) * sort.dir;
      });
  }, [state.sales, q, etat, sort]);

  const totals = useMemo(() => {
    let ttc = 0, ht = 0, com = 0, dv = 0;
    for (const s of rows) {
      if (isCancelled(s)) continue;
      ttc += ttcOf(s); ht += htOf(s); com += comOf(s);
      if (etatKey(s["ETAT"]) === "DV") dv++;
    }
    return { ttc, ht, com, dv };
  }, [rows]);

  const etatsDispo = useMemo(() => [...new Set(state.sales.map((s) => etatKey(s["ETAT"])).filter(Boolean))].sort(), [state.sales]);

  const shiftMonth = (d) => {
    setLimit(PAGE);
    setPeriod((p) => {
      const m = p.month + d;
      return { ...p, all: false, month: (m + 12) % 12, year: p.year + Math.floor(m / 12) };
    });
  };

  const download = () => {
    if (!rows.length) return toast.info("Rien à exporter");
    const url = URL.createObjectURL(new Blob([csvOf(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventes-${period.all ? "toutes" : `${period.year}-${String(period.month + 1).padStart(2, "0")}`}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: key === "date" || COLS.find((c) => c.key === key)?.num ? -1 : 1 }));

  return (
    <Page>
      <PageHeader
        eyebrow="Ventes"
        title={period.all ? <>Toutes les <em>ventes</em></> : <>{MOIS[period.month]} <em>{period.year}</em></>}
        sub={loading ? "Chargement…" : `${rows.length} vente${rows.length > 1 ? "s" : ""}${rows.length !== state.sales.length ? ` sur ${state.sales.length}` : ""}`}
      >
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn !px-3" onClick={() => shiftMonth(-1)} aria-label="Mois précédent">‹</button>
          <button type="button" className={`btn ${!period.all && period.month === now.getMonth() && period.year === now.getFullYear() ? "btn-primary" : ""}`} onClick={() => { setLimit(PAGE); setPeriod({ all: false, month: now.getMonth(), year: now.getFullYear() }); }}>Ce mois</button>
          <button type="button" className="btn !px-3" onClick={() => shiftMonth(1)} aria-label="Mois suivant">›</button>
        </div>
        <button type="button" className={`btn ${period.all ? "btn-primary" : ""}`} onClick={() => { setLimit(PAGE); setPeriod((p) => ({ ...p, all: !p.all })); }}>
          {period.all ? "Par mois" : "Tout afficher"}
        </button>
        <button type="button" className="btn" onClick={download}>Exporter (Excel)</button>
      </PageHeader>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <Kpi label="Chiffre TTC" value={euros(totals.ttc)} hint="hors annulées" loading={loading} />
        <Kpi label="Chiffre HT" value={euros(totals.ht)} hint="hors annulées" loading={loading} />
        <Kpi label="Ventes DV" value={totals.dv} hint={`sur ${rows.length} ligne${rows.length > 1 ? "s" : ""}`} loading={loading} />
        <Kpi label="Commissions" value={euros(totals.com)} hint="selon barème" loading={loading} />
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Filtrer : nom, téléphone, ville, vendeur, BC…" className="field flex-1" aria-label="Filtrer les ventes" />
        <select value={etat} onChange={(e) => { setEtat(e.target.value); setLimit(PAGE); }} className="field sm:w-48 cursor-pointer" aria-label="Filtrer par état">
          <option value="">Tous les états</option>
          {etatsDispo.map((e) => <option key={e} value={e}>{e === "EN ATTENTE" ? "En attente" : e}</option>)}
        </select>
      </div>

      {state.error && <p className="mb-4 text-bad">{state.error}</p>}

      <section className="panel overflow-x-auto">
        <table className="min-w-full text-[13.5px]">
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.key} className={`${c.hide || ""} border-b border-line-2 px-3 py-2.5 font-normal text-[11px] uppercase tracking-[0.14em] text-ink-3 bg-paper-2 ${c.num ? "text-right" : "text-left"} whitespace-nowrap`}>
                  <button type="button" onClick={() => toggleSort(c.key)} className="uppercase tracking-[0.14em] hover:text-ink">
                    {c.label}{sort.key === c.key ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [0, 1, 2, 3, 4].map((i) => (
                <tr key={i}><td colSpan={COLS.length} className="px-3 py-2"><div className="h-6 rounded bg-soft animate-pulse" /></td></tr>
              ))
            ) : rows.length === 0 ? (
              <tr><td colSpan={COLS.length} className="px-3 py-10 text-center text-ink-3">Aucune vente {period.all ? "" : "ce mois-ci"}{q || etat ? " avec ces filtres" : ""}.</td></tr>
            ) : (
              rows.slice(0, limit).map((s) => {
                const ttc = ttcOf(s);
                const pct = ttc ? Math.min(100, (paidOf(s) / ttc) * 100) : 0;
                const incomplete = !s["ADRESSE DU CLIENT"] || !s["VILLE"];
                return (
                  <tr
                    key={s._id}
                    onClick={() => router.push(`/file/details/${s._id}`)}
                    className={`cursor-pointer border-b border-line-2 last:border-b-0 hover:bg-soft transition-colors ${isCancelled(s) ? "opacity-50 line-through decoration-ink-3" : ""}`}
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap text-ink-2">{fmtDay(s["DATE DE VENTE"])}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Link href={`/file/details/${s._id}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline underline-offset-4">
                        {[s["NOM DU CLIENT"], s["prenom"]].filter(Boolean).join(" ") || "—"}
                      </Link>
                      {incomplete && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle" style={{ background: "var(--warn)" }} title="Adresse ou ville manquante" aria-label="Adresse ou ville manquante" />}
                    </td>
                    <td className="hidden lg:table-cell px-3 py-2.5 text-ink-2">{s["VILLE"]}</td>
                    <td className="hidden md:table-cell px-3 py-2.5 text-ink-2">{s["VENDEUR"]}</td>
                    <td className="hidden xl:table-cell px-3 py-2.5 text-ink-3 tabular-nums">{s["NUMERO BC"]}</td>
                    <td className="hidden lg:table-cell px-3 py-2.5 text-ink-2 max-w-[220px] truncate">{s["DESIGNATION"]}</td>
                    <td className="px-3 py-2.5"><EtatChip etat={s["ETAT"]} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{ttc ? euros(ttc) : "—"}</td>
                    <td className="hidden md:table-cell px-3 py-2.5 text-right tabular-nums whitespace-nowrap text-ink-2">{htOf(s) ? euros(htOf(s)) : "—"}</td>
                    <td className="hidden xl:table-cell px-3 py-2.5 text-right tabular-nums whitespace-nowrap text-ink-2">{comOf(s) ? euros(comOf(s)) : "—"}</td>
                    <td className="hidden md:table-cell px-3 py-2.5">
                      {ttc ? (
                        <div className="w-20 ml-auto h-1.5 rounded-full bg-soft overflow-hidden" title={`${euros(paidOf(s))} payés`}>
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--ok)" }} />
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      {!loading && rows.length > limit && (
        <div className="mt-4 text-center">
          <button type="button" className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            Afficher {Math.min(PAGE, rows.length - limit)} de plus ({rows.length - limit} restantes)
          </button>
        </div>
      )}
    </Page>
  );
}
