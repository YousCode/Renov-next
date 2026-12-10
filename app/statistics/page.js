"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { Page, PageHeader, Panel, EtatChip } from "@/components/ui";
import { euros, etatKey } from "@/lib/planning";

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MOIS_COURTS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

const norm = (s) => String(s ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const n = (v) => {
  const x = Number(String(v ?? "").replace(/[%€\s ]/g, "").replace(",", "."));
  return Number.isFinite(x) ? x : 0;
};
const ttcOf = (s) => n(s["MONTANT TTC"] ?? s["MONTANT TTC "]);
const htOf = (s) => {
  const ht = n(s["MONTANT HT"]);
  if (ht) return ht;
  const tva = n(s["TAUX TVA"]);
  return tva ? ttcOf(s) / (1 + tva / 100) : 0;
};
const cancelled = (s) => norm(s["ETAT"]).startsWith("annul");
// Une vente « signée » : état DV, ou un montant renseigné sur une vente non annulée sans état
const signed = (s) => !cancelled(s) && (etatKey(s["ETAT"]) === "DV" || (!s["ETAT"] && ttcOf(s) > 0));
const sellersOf = (s) => String(s["VENDEUR"] || "").split("/").map((x) => x.trim()).filter(Boolean);
const title = (s) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase());

/** Bornes UTC [début, fin[ d'une période (mois ou année), décalée de `back` périodes */
function bounds(p, back = 0) {
  if (p.mode === "annee") return [new Date(Date.UTC(p.year - back, 0, 1)), new Date(Date.UTC(p.year - back + 1, 0, 1))];
  return [new Date(Date.UTC(p.year, p.month - back, 1)), new Date(Date.UTC(p.year, p.month - back + 1, 1))];
}
const inRange = (s, [a, b]) => {
  const d = new Date(s["DATE DE VENTE"]);
  return d >= a && d < b;
};

function stats(sales) {
  const out = { rdv: 0, dv: 0, dnv: 0, ttc: 0, ht: 0, com: 0, sellers: {} };
  for (const s of sales) {
    if (cancelled(s)) continue;
    out.rdv++;
    const k = etatKey(s["ETAT"]);
    if (k === "DNV") out.dnv++;
    const names = sellersOf(s);
    const share = names.length || 1;
    const isSigned = signed(s);
    if (isSigned) {
      out.dv++;
      out.ttc += ttcOf(s);
      out.ht += htOf(s);
      out.com += n(s["Montant commissions en €"]);
    }
    for (const raw of names) {
      const key = norm(raw);
      const v = (out.sellers[key] ||= { name: title(raw), rdv: 0, dv: 0, ttc: 0, com: 0 });
      v.rdv += 1 / share;
      if (isSigned) {
        v.dv += 1 / share;
        v.ttc += ttcOf(s) / share;
        v.com += n(s["Montant commissions en €"]) / share;
      }
    }
  }
  out.taux = out.rdv ? out.dv / out.rdv : 0;
  out.panier = out.dv ? out.ttc / out.dv : 0;
  return out;
}

function Trend({ cur, prev, money }) {
  if (!prev) return <span className="text-ink-3">pas de comparaison</span>;
  const d = ((cur - prev) / prev) * 100;
  const up = d >= 0;
  return (
    <span>
      <span style={{ color: up ? "var(--ok)" : "var(--bad)" }}>{up ? "▲" : "▼"} {Math.abs(d).toFixed(0)} %</span>
      <span className="text-ink-3"> vs {money ? euros(prev) : Math.round(prev)}</span>
    </span>
  );
}

function Stat({ label, value, children, loading }) {
  return (
    <div className="panel px-5 pt-4 pb-4">
      <div className="eyebrow">{label}</div>
      <div className="font-display text-[30px] md:text-[34px] leading-tight mt-2">{loading ? "…" : value}</div>
      <div className="text-[12.5px] mt-1 min-h-[18px]">{loading ? "" : children}</div>
    </div>
  );
}

export default function StatisticsPage() {
  const [now] = useState(() => new Date());
  const [period, setPeriod] = useState({ mode: "mois", month: now.getMonth(), year: now.getFullYear() });
  const [state, setState] = useState({ key: null, sales: [], error: null });
  const [seller, setSeller] = useState(null);

  // une seule requête : période affichée + période précédente
  const [from] = bounds(period, 1);
  const [, to] = bounds(period, 0);
  const reqKey = `${from.toISOString()}|${to.toISOString()}`;

  useEffect(() => {
    const ctrl = new AbortController();
    const [a, b] = reqKey.split("|");
    fetch(`/api/ventes?from=${a}&to=${b}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Session expirée, reconnectez-vous." : "Chargement impossible.");
        return r.json();
      })
      .then((d) => setState({ key: reqKey, sales: d.data || [], error: null }))
      .catch((e) => e.name !== "AbortError" && setState({ key: reqKey, sales: [], error: e.message }));
    return () => ctrl.abort();
  }, [reqKey]);

  const loading = state.key !== reqKey;
  const curSales = useMemo(() => state.sales.filter((s) => inRange(s, bounds(period, 0))), [state.sales, period]);
  const prevSales = useMemo(() => state.sales.filter((s) => inRange(s, bounds(period, 1))), [state.sales, period]);
  const cur = useMemo(() => stats(curSales), [curSales]);
  const prev = useMemo(() => stats(prevSales), [prevSales]);

  const ranking = useMemo(() => Object.entries(cur.sellers).sort((a, b) => b[1].ttc - a[1].ttc || b[1].rdv - a[1].rdv), [cur]);
  const maxTtc = ranking[0]?.[1].ttc || 1;

  // Année : CA signé par mois
  const byMonth = useMemo(() => {
    if (period.mode !== "annee") return [];
    const m = Array.from({ length: 12 }, () => ({ ttc: 0, dv: 0 }));
    for (const s of curSales) if (signed(s)) {
      const i = new Date(s["DATE DE VENTE"]).getUTCMonth();
      m[i].ttc += ttcOf(s);
      m[i].dv++;
    }
    return m;
  }, [curSales, period.mode]);
  const maxMonth = Math.max(1, ...byMonth.map((x) => x.ttc));

  const sellerSales = useMemo(() => {
    if (!seller) return [];
    return curSales
      .filter((s) => sellersOf(s).some((x) => norm(x) === seller))
      .sort((a, b) => new Date(b["DATE DE VENTE"]) - new Date(a["DATE DE VENTE"]));
  }, [seller, curSales]);

  const shift = (d) => {
    setSeller(null);
    setPeriod((p) => {
      if (p.mode === "annee") return { ...p, year: p.year + d };
      const m = p.month + d;
      return { ...p, month: (m + 12) % 12, year: p.year + Math.floor(m / 12) };
    });
  };
  const isNow = period.year === now.getFullYear() && (period.mode === "annee" || period.month === now.getMonth());

  return (
    <>
      <Navbar />
      <Page>
        <PageHeader
          eyebrow="Statistiques"
          title={period.mode === "annee" ? <>Année <em>{period.year}</em></> : <>{MOIS[period.month]} <em>{period.year}</em></>}
          sub={`Comparé ${period.mode === "annee" ? `à ${period.year - 1}` : `à ${MOIS[(period.month + 11) % 12].toLowerCase()}`} · ventes annulées exclues`}
        >
          <div className="flex rounded-xl border border-line overflow-hidden">
            {[["mois", "Mois"], ["annee", "Année"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => { setSeller(null); setPeriod((p) => ({ ...p, mode: k })); }}
                className={`px-4 h-10 text-[13.5px] ${period.mode === k ? "bg-ink text-paper" : "hover:bg-soft"}`}>{l}</button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" className="btn !px-3" onClick={() => shift(-1)} aria-label="Période précédente">‹</button>
            <button type="button" className={`btn ${isNow ? "btn-primary" : ""}`} onClick={() => { setSeller(null); setPeriod((p) => ({ ...p, month: now.getMonth(), year: now.getFullYear() })); }}>
              {period.mode === "annee" ? "Cette année" : "Ce mois"}
            </button>
            <button type="button" className="btn !px-3" onClick={() => shift(1)} aria-label="Période suivante">›</button>
          </div>
        </PageHeader>

        {state.error && <p className="mb-4 text-bad">{state.error}</p>}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
          <Stat label="Chiffre signé" value={euros(cur.ttc)} loading={loading}><Trend cur={cur.ttc} prev={prev.ttc} money /></Stat>
          <Stat label="Ventes (DV)" value={cur.dv} loading={loading}><Trend cur={cur.dv} prev={prev.dv} /></Stat>
          <Stat label="Transformation" value={`${Math.round(cur.taux * 100)} %`} loading={loading}>
            <span className="text-ink-3">{cur.dv} DV sur {cur.rdv} rendez-vous</span>
          </Stat>
          <Stat label="Panier moyen" value={euros(cur.panier)} loading={loading}><Trend cur={cur.panier} prev={prev.panier} money /></Stat>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4 [&>*]:min-w-0">
          <Panel title="Vendeurs" sub="Classés par chiffre signé · cliquez pour voir le détail">
            {loading ? (
              <div className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-lg bg-soft animate-pulse" />)}</div>
            ) : ranking.length === 0 ? (
              <p className="py-8 text-center text-ink-3">Aucun rendez-vous sur cette période.</p>
            ) : (
              <ol className="space-y-1">
                {ranking.map(([key, v], i) => (
                  <li key={key}>
                    <button type="button" onClick={() => setSeller((s) => (s === key ? null : key))}
                      className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors ${seller === key ? "bg-accent-soft" : "hover:bg-soft"}`}>
                      <div className="flex items-baseline gap-3">
                        <span className="w-5 text-ink-3 font-display text-[17px]">{i + 1}</span>
                        <span className="flex-1 font-medium truncate">{v.name}</span>
                        <span className="font-display text-[18px] tabular-nums">{euros(v.ttc)}</span>
                      </div>
                      <div className="ml-8 mt-1.5 h-1.5 rounded-full bg-soft overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${(v.ttc / maxTtc) * 100}%`, background: "var(--accent)" }} />
                      </div>
                      <div className="ml-8 mt-1 text-[12px] text-ink-3">
                        {Math.round(v.dv * 10) / 10} DV / {Math.round(v.rdv * 10) / 10} RDV · {v.rdv ? Math.round((v.dv / v.rdv) * 100) : 0} %{v.com ? ` · commission ${euros(v.com)}` : ""}
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Panel>

          <div className="space-y-4 min-w-0">
            {seller ? (
              <Panel title={cur.sellers[seller]?.name || "Vendeur"} sub={`${sellerSales.length} rendez-vous sur la période`}
                action={<button type="button" onClick={() => setSeller(null)} className="text-[13px] text-ink-3 hover:text-ink">Fermer ×</button>}>
                <ul className="divide-y divide-line-2 max-h-[420px] overflow-y-auto -mx-1">
                  {sellerSales.map((s) => (
                    <li key={s._id}>
                      <Link href={`/file/details/${s._id}`} className="flex items-center gap-3 px-1 py-2.5 hover:bg-soft rounded-lg">
                        <span className="w-14 text-[12.5px] text-ink-3">{new Date(s["DATE DE VENTE"]).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate font-medium text-[13.5px]">{s["NOM DU CLIENT"]}</span>
                          <span className="block truncate text-[12px] text-ink-3">{s["DESIGNATION"]}</span>
                        </span>
                        <EtatChip etat={s["ETAT"]} />
                        <span className="w-20 text-right tabular-nums text-[13px]">{ttcOf(s) ? euros(ttcOf(s)) : ""}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : (
              <Panel title="Résultats des rendez-vous">
                {[
                  ["Vendus (DV)", cur.dv, "var(--ok)"],
                  ["Non vendus (DNV)", cur.dnv, "var(--bad)"],
                  ["Autres (en attente, ND…)", cur.rdv - cur.dv - cur.dnv, "var(--fg-3)"],
                ].map(([l, v, c]) => (
                  <div key={l} className="py-2">
                    <div className="flex justify-between text-[13.5px]"><span>{l}</span><b className="font-medium tabular-nums">{loading ? "…" : v}</b></div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-soft overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${cur.rdv ? (v / cur.rdv) * 100 : 0}%`, background: c }} />
                    </div>
                  </div>
                ))}
                <div className="mt-3 pt-3 border-t border-line-2 grid grid-cols-2 gap-3 text-[13px]">
                  <div><div className="text-ink-3">Chiffre HT</div><div className="font-display text-[20px]">{euros(cur.ht)}</div></div>
                  <div><div className="text-ink-3">Commissions</div><div className="font-display text-[20px]">{euros(cur.com)}</div></div>
                </div>
              </Panel>
            )}

            {period.mode === "annee" && (
              <Panel title="Chiffre signé par mois">
                <div className="flex items-end gap-1.5 h-40">
                  {byMonth.map((m, i) => (
                    <button key={i} type="button" title={`${MOIS[i]} : ${euros(m.ttc)} · ${m.dv} DV`}
                      onClick={() => { setSeller(null); setPeriod((p) => ({ ...p, mode: "mois", month: i })); }}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1 group">
                      <div className="w-full rounded-t-md group-hover:opacity-80" style={{ height: `${(m.ttc / maxMonth) * 100}%`, minHeight: m.ttc ? 3 : 0, background: "var(--accent)" }} />
                      <span className="text-[10.5px] text-ink-3">{MOIS_COURTS[i]}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] text-ink-3">Cliquez sur un mois pour l&apos;ouvrir.</p>
              </Panel>
            )}
          </div>
        </div>
      </Page>
    </>
  );
}
