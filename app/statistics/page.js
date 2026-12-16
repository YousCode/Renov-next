"use client";

import { useState, useEffect, useMemo } from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import { fr } from "date-fns/locale/fr";
import Navbar from "@/components/Navbar";
import { Page, Card, Kpi, Segmented, SearchInput, Chip, Dialog, Empty, ErrorNote } from "@/components/adat/ui";
import "react-datepicker/dist/react-datepicker.css";

registerLocale("fr", fr);

// ─────────────────────────────────────────────────────────────
// Utils
// ─────────────────────────────────────────────────────────────
const norm = (s) => {
  if (s === null || s === undefined || s === "") return "";
  return String(s).trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
};

const fmtCur = (n, compact = false) => {
  if (compact && Math.abs(n) >= 1000)
    return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", notation: "compact", maximumFractionDigits: 1 }).format(n);
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n || 0);
};

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("fr-FR") : "";
const plural = (n, word) => `${n.toLocaleString("fr-FR")} ${word}${n > 1 ? "s" : ""}`;

const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const PERIODS = [["mois", "Mois"], ["annee", "Année"], ["personnalise", "Personnalisé"]];

// Cinq teintes distinguables (daltonisme compris), le reste est regroupé dans « Autres ».
const COLORS = ["#4a9a3c", "#2a78d6", "#d98a00", "#8a5cd0", "#d1497a"];
const OTHERS = "#9a9a9f";

// ─────────────────────────────────────────────────────────────
// Helpers : filtrage & stats
// ─────────────────────────────────────────────────────────────
function filterByPeriod(sales, filter, selectedDate, startDate, endDate, offset = 0) {
  return sales.filter((sale) => {
    const d = new Date(sale["DATE DE VENTE"]);
    if (filter === "mois") {
      // partir du 1er : le 31, reculer d'un mois retombait sur le mois en cours
      const ref = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - offset, 1);
      return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
    }
    if (filter === "annee") {
      return d.getFullYear() === selectedDate.getFullYear() - offset;
    }
    if (filter === "personnalise") {
      if (offset === 0) return d >= startDate && d <= endDate;
      const dur = endDate - startDate;
      const pEnd = new Date(startDate.getTime() - 1);
      const pStart = new Date(pEnd.getTime() - dur);
      return d >= pStart && d <= pEnd;
    }
    return true;
  });
}

function computeStats(sales) {
  return sales.reduce((acc, sale) => {
    if (norm(sale["ETAT"]) === "annule") return acc;
    const vendeur = sale["VENDEUR"];
    if (!vendeur) {
      acc.totalTTC  += parseFloat(sale["MONTANT TTC"]) || 0;
      acc.totalCount += 1;
      return acc;
    }
    const names = vendeur.split("/").map(norm).filter(Boolean);
    const ttc   = parseFloat(sale["MONTANT TTC"])  || 0;
    const ht    = parseFloat(sale["MONTANT HT"])   || 0;
    const com   = parseFloat(sale["Montant commissions en €"]) || 0;
    const share = names.length;

    names.forEach((n) => {
      if (!acc.sellers[n]) acc.sellers[n] = { ttc: 0, ht: 0, com: 0, count: 0 };
      acc.sellers[n].ttc   += ttc / share;
      acc.sellers[n].ht    += ht  / share;
      acc.sellers[n].com   += com / share;
      acc.sellers[n].count += 1   / share;
    });
    acc.totalTTC   += ttc;
    acc.totalCount += 1;
    return acc;
  }, { sellers: {}, totalTTC: 0, totalCount: 0 });
}

// Chiffre d'affaires et nombre de ventes par mois d'une année
function computeYear(sales, year) {
  const out = Array.from({ length: 12 }, () => ({ ttc: 0, count: 0 }));
  sales.forEach((s) => {
    if (norm(s["ETAT"]) === "annule") return;
    const d = new Date(s["DATE DE VENTE"]);
    if (d.getFullYear() !== year) return;
    out[d.getMonth()].ttc += parseFloat(s["MONTANT TTC"]) || 0;
    out[d.getMonth()].count += 1;
  });
  return out;
}

// Chiffre d'affaires par prestation : les 6 premières, puis « Autres »
function computeWorks(sales) {
  const map = new Map();
  sales.forEach((s) => {
    if (norm(s["ETAT"]) === "annule") return;
    const key = norm(s["DESIGNATION"]);
    const cur = map.get(key) || { label: key ? String(s["DESIGNATION"]).trim() : "Non renseigné", ttc: 0 };
    cur.ttc += parseFloat(s["MONTANT TTC"]) || 0;
    map.set(key, cur);
  });
  const all = [...map.values()].filter((w) => w.ttc > 0).sort((a, b) => b.ttc - a.ttc);
  const rest = all.slice(6).reduce((t, w) => t + w.ttc, 0);
  return rest > 0 ? [...all.slice(0, 6), { label: "Autres", ttc: rest }] : all;
}

// Graduation ronde au-dessus du maximum (1, 2 ou 5 × puissance de 10)
function niceMax(v) {
  if (v <= 0) return 1;
  const step = v / 4, pow = 10 ** Math.floor(Math.log10(step));
  const unit = [1, 2, 2.5, 5, 10].find((u) => u * pow >= step) * pow;
  return unit * Math.ceil(v / unit);
}

// ─────────────────────────────────────────────────────────────
// Éléments d'affichage
// ─────────────────────────────────────────────────────────────
const Trend = ({ current, previous, suffix = "vs période précédente" }) => {
  if (!previous) return null;
  const delta = previous > 0 ? ((current - previous) / previous) * 100 : 0;
  const up = delta >= 0;
  return (
    <span>
      <span className={up ? "adat-up" : "adat-down"}>{up ? "↑" : "↓"} {Math.abs(delta).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span>
      {suffix && ` ${suffix}`}
    </span>
  );
};

function YearChart({ data, year, month, onMonth }) {
  const top = niceMax(Math.max(...data.map((m) => m.ttc)));
  const ticks = [0, 0.5, 1];
  return (
    <div className="adat-cols">
      <div className="ticks" aria-hidden="true">
        {ticks.map((t) => <span key={t} style={{ bottom: `${t * 92}%` }}>{fmtCur(t * top, true)}</span>)}
      </div>
      <div className="plot">
        {ticks.slice(1).map((t) => <i key={t} style={{ bottom: `${t * 92}%` }} />)}
        {data.map((m, i) => (
          <button key={i} type="button" className={`col${month === null || month === i ? " on" : ""}`} onClick={() => onMonth(i)}
            aria-label={`${MONTHS[i]} ${year} : ${fmtCur(m.ttc)}, ${plural(m.count, "vente")}`}>
            <i style={{ height: `${(m.ttc / top) * 92}%` }} />
            <span className="adat-tip">{MONTHS[i]} {year}<b>{fmtCur(m.ttc)}</b>{plural(m.count, "vente")}</span>
          </button>
        ))}
      </div>
      <div className="names" aria-hidden="true">
        {MONTHS.map((m, i) => <span key={m} className={month === i ? "on" : ""}>{m}</span>)}
      </div>
    </div>
  );
}

function SellerDonut({ parts, total, onSelect }) {
  const [hover, setHover] = useState(null);
  const R = 50, C = 2 * Math.PI * R, GAP = parts.length > 1 ? 2 : 0;
  const arcs = parts.map((p, i) => ({
    ...p,
    len: (p.ttc / total) * C,
    from: (parts.slice(0, i).reduce((t, q) => t + q.ttc, 0) / total) * C,
  }));
  const shown = parts.find((p) => p.name === hover);
  return (
    <div className="adat-donut" onPointerLeave={() => setHover(null)}>
      <div className="rg">
        <svg viewBox="0 0 120 120" role="img" aria-label="Répartition du chiffre d'affaires par vendeur">
          {arcs.map((a) => (
            <circle key={a.name} cx="60" cy="60" r={R} stroke={a.color} opacity={hover && hover !== a.name ? 0.28 : 1}
              strokeDasharray={`${Math.max(0.6, a.len - GAP)} ${C}`} strokeDashoffset={-a.from}
              style={{ cursor: a.others ? "default" : "pointer" }}
              onPointerEnter={() => setHover(a.name)} onClick={() => !a.others && onSelect(a.name)} />
          ))}
        </svg>
        <div className="mid">
          <b>{fmtCur(shown ? shown.ttc : total, true)}</b>
          <small>{shown ? shown.name : "Total TTC"}</small>
        </div>
      </div>
      <div className="adat-legend">
        {parts.map((p) => {
          const Tag = p.others ? "div" : "button";
          return (
            <Tag key={p.name} {...(p.others ? {} : { type: "button", onClick: () => onSelect(p.name) })} onPointerEnter={() => setHover(p.name)}>
              <i style={{ background: p.color }} />
              <span>{p.name}</span>
              <b>{((p.ttc / total) * 100).toFixed(0)} %</b>
            </Tag>
          );
        })}
      </div>
    </div>
  );
}

const Skeleton = () => (
  <>
    <div className="adat-grid">{[0, 1, 2, 3].map((i) => <Card key={i}><span className="adat-sk" style={{ height: 12, width: 90 }} /><span className="adat-sk" style={{ height: 30, width: 130, marginTop: 10 }} /><span className="adat-sk" style={{ height: 12, width: 110, marginTop: 12 }} /></Card>)}</div>
    <Card><span className="adat-sk" style={{ height: 250 }} /></Card>
    <div className="adat-grid two">{[0, 1].map((i) => <Card key={i}><span className="adat-sk" style={{ height: 180 }} /></Card>)}</div>
  </>
);

// ─────────────────────────────────────────────────────────────
// Composant principal
// ─────────────────────────────────────────────────────────────
export default function StatisticsDashboard() {
  const [sales, setSales]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState(null);

  const [filter, setFilter]             = useState("mois");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [startDate, setStartDate]       = useState(new Date());
  const [endDate, setEndDate]           = useState(new Date());

  const [selectedSeller, setSelectedSeller] = useState(null);
  const [bestSeller, setBestSeller]         = useState(null);
  const [search, setSearch]                 = useState("");

  // Fetch
  useEffect(() => {
    fetch("/api/ventes")
      .then(r => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then(data => {
        const d = data.data || [];
        setSales(d);
        // Meilleur vendeur, toutes périodes confondues
        const totals = d.reduce((acc, s) => {
          if (norm(s["ETAT"]) === "annule") return acc;
          (s["VENDEUR"] || "").split("/").map(norm).filter(Boolean).forEach(n => {
            acc[n] = (acc[n] || 0) + (parseFloat(s["MONTANT TTC"]) || 0);
          });
          return acc;
        }, {});
        const top = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];
        if (top) setBestSeller(top[0]);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Périodes
  const currentSales  = useMemo(() => filterByPeriod(sales, filter, selectedDate, startDate, endDate, 0), [sales, filter, selectedDate, startDate, endDate]);
  const previousSales = useMemo(() => filterByPeriod(sales, filter, selectedDate, startDate, endDate, 1), [sales, filter, selectedDate, startDate, endDate]);

  const current  = useMemo(() => computeStats(currentSales),  [currentSales]);
  const previous = useMemo(() => computeStats(previousSales), [previousSales]);
  const works    = useMemo(() => computeWorks(currentSales),  [currentSales]);

  const year = (filter === "personnalise" ? endDate || selectedDate : selectedDate).getFullYear();
  const yearData = useMemo(() => computeYear(sales, year), [sales, year]);

  // Classement vendeurs (tous, dynamiques). La recherche ne filtre que le tableau, pas les totaux.
  const sellers = useMemo(() => Object.entries(current.sellers).sort((a, b) => b[1].ttc - a[1].ttc), [current.sellers]);
  const listed = sellers.filter(([s]) => !search || s.includes(norm(search)));
  const totalSellersTTC = sellers.reduce((s, [, d]) => s + d.ttc, 0);
  const totalCom = sellers.reduce((s, [, d]) => s + d.com, 0);
  const restTTC = sellers.slice(COLORS.length).reduce((t, [, d]) => t + d.ttc, 0);
  const parts = [
    ...sellers.slice(0, COLORS.length).map(([name, d], i) => ({ name, ttc: d.ttc, color: COLORS[i] })),
    ...(restTTC > 0 ? [{ name: "Autres", ttc: restTTC, color: OTHERS, others: true }] : []),
  ].filter((p) => p.ttc > 0);

  // Ventes du vendeur sélectionné (pour la fiche)
  const sellerSales = useMemo(() => {
    if (!selectedSeller) return [];
    return currentSales
      .filter(s => norm(s["ETAT"]) !== "annule" && (s["VENDEUR"] || "").split("/").map(norm).includes(selectedSeller))
      .sort((a, b) => new Date(b["DATE DE VENTE"]) - new Date(a["DATE DE VENTE"]))
      .slice(0, 10);
  }, [selectedSeller, currentSales]);

  const avgCurrent  = current.totalCount  > 0 ? current.totalTTC  / current.totalCount  : 0;
  const avgPrevious = previous.totalCount > 0 ? previous.totalTTC / previous.totalCount : 0;

  const periodLabel = filter === "mois"
    ? selectedDate.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
    : filter === "annee" ? `Année ${selectedDate.getFullYear()}` : `Du ${fmtDate(startDate)} au ${fmtDate(endDate)}`;

  const seller = selectedSeller && current.sellers[selectedSeller];
  const picker = { locale: "fr", className: "adat-inp sm" };

  return (
    <>
      <Navbar />
      <Page
        title="Statistiques"
        sub={<span style={{ display: "inline-block" }}>{periodLabel.charAt(0).toUpperCase() + periodLabel.slice(1)}</span>}
        actions={
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, position: "relative", zIndex: 30 }}>
            <Segmented label="Période" value={filter} onChange={setFilter} options={PERIODS} />
            {filter === "mois" && (
              <span style={{ width: 96 }}><DatePicker {...picker} selected={selectedDate} onChange={(d) => d && setSelectedDate(d)} dateFormat="MM/yyyy" showMonthYearPicker /></span>
            )}
            {filter === "annee" && (
              <span style={{ width: 80 }}><DatePicker {...picker} selected={selectedDate} onChange={(d) => d && setSelectedDate(d)} dateFormat="yyyy" showYearPicker /></span>
            )}
            {filter === "personnalise" && (
              <>
                <span style={{ width: 112 }}><DatePicker {...picker} selected={startDate} onChange={(d) => d && setStartDate(d)} selectsStart startDate={startDate} endDate={endDate} dateFormat="dd/MM/yyyy" placeholderText="Début" /></span>
                <span className="adat-mute">au</span>
                <span style={{ width: 112 }}><DatePicker {...picker} selected={endDate} onChange={(d) => d && setEndDate(d)} selectsEnd startDate={startDate} endDate={endDate} dateFormat="dd/MM/yyyy" placeholderText="Fin" /></span>
              </>
            )}
          </div>
        }
      >
        <div className="adat-stack">
          {loading ? <Skeleton /> : error ? <ErrorNote>Statistiques indisponibles : {error}</ErrorNote> : (
            <>
              <div className="adat-grid">
                <Kpi label="Chiffre d'affaires TTC" value={fmtCur(current.totalTTC)}><Trend current={current.totalTTC} previous={previous.totalTTC} /></Kpi>
                <Kpi label="Ventes" value={current.totalCount.toLocaleString("fr-FR")}><Trend current={current.totalCount} previous={previous.totalCount} /></Kpi>
                <Kpi label="Panier moyen" value={fmtCur(avgCurrent)}><Trend current={avgCurrent} previous={avgPrevious} /></Kpi>
                <Kpi label="Commissions" value={fmtCur(totalCom)}>Total des vendeurs</Kpi>
              </div>

              <Card title={`Chiffre d'affaires ${year}`} sub="Par mois, TTC. Cliquez sur un mois pour l'afficher.">
                <YearChart
                  data={yearData} year={year} month={filter === "mois" ? selectedDate.getMonth() : null}
                  onMonth={(m) => { setSelectedDate(new Date(year, m, 1)); setFilter("mois"); }}
                />
              </Card>

              <div className="adat-grid two">
                <Card title="Répartition par vendeur" sub="Part du chiffre d'affaires">
                  {parts.length ? <SellerDonut parts={parts} total={totalSellersTTC} onSelect={setSelectedSeller} /> : <Empty title="Aucune vente sur cette période" />}
                </Card>
                <Card title="Répartition par prestation" sub="Chiffre d'affaires TTC">
                  {works.length ? works.map((w) => (
                    <div key={w.label} className="adat-hbar" title={w.label}>
                      <span>{w.label}</span>
                      <div><i style={{ width: `${(w.ttc / Math.max(...works.map((x) => x.ttc))) * 100}%` }} /></div>
                      <b>{fmtCur(w.ttc)}</b>
                    </div>
                  )) : <Empty title="Aucune vente sur cette période" />}
                </Card>
              </div>

              <Card
                flush
                title="Classement des vendeurs"
                action={<SearchInput style={{ width: 190 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filtrer" aria-label="Filtrer les vendeurs" />}
              >
                {listed.length === 0 ? (
                  <Empty title={search ? "Aucun vendeur trouvé" : "Aucune vente sur cette période"} />
                ) : (
                  <div className="adat-tblwrap">
                    <table className="adat-tbl">
                      <thead>
                        <tr>
                          <th className="num">Rang</th><th>Vendeur</th><th className="num">Ventes</th><th className="num">CA TTC</th>
                          <th style={{ minWidth: 150 }}>Part du CA</th><th className="num">Commissions</th><th className="num">Évolution</th>
                        </tr>
                      </thead>
                      <tbody>
                        {listed.map(([name, { ttc, com, count }]) => {
                          const share = totalSellersTTC > 0 ? (ttc / totalSellersTTC) * 100 : 0;
                          const prev = previous.sellers[name];
                          return (
                            <tr key={name} style={{ cursor: "pointer" }} onClick={() => setSelectedSeller(name)}>
                              <td className="num adat-mute" style={{ width: 60 }}>{sellers.findIndex(([s]) => s === name) + 1}</td>
                              <td>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                                  <button type="button" className="adat-name">{name}</button>
                                  {name === bestSeller && <Chip tone="ok">Meilleur vendeur</Chip>}
                                </span>
                              </td>
                              <td className="num">{Math.round(count)}</td>
                              <td className="num"><b style={{ fontWeight: 600 }}>{fmtCur(ttc)}</b></td>
                              <td>
                                <span style={{ display: "grid", gridTemplateColumns: "1fr 38px", alignItems: "center", gap: 10 }}>
                                  <span className="adat-prog"><i style={{ width: `${share}%` }} /></span>
                                  <span className="num">{share.toFixed(0)} %</span>
                                </span>
                              </td>
                              <td className="num">{fmtCur(com)}</td>
                              <td className="num">{prev ? <Trend current={ttc} previous={prev.ttc} suffix="" /> : <span className="adat-mute">Nouveau</span>}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </Page>

      {seller && (
        <Dialog
          title={<span style={{ textTransform: "capitalize" }}>{selectedSeller}</span>}
          sub={`${periodLabel}${selectedSeller === bestSeller ? " · meilleur vendeur toutes périodes" : ""}`}
          onClose={() => setSelectedSeller(null)}
        >
          <dl className="adat-dl">
            <dt>CA TTC</dt><dd><b>{fmtCur(seller.ttc)}</b> <Trend current={seller.ttc} previous={previous.sellers[selectedSeller]?.ttc} suffix="" /></dd>
            <dt>CA HT</dt><dd>{fmtCur(seller.ht)}</dd>
            <dt>Commissions</dt><dd>{fmtCur(seller.com)}</dd>
            <dt>Ventes</dt><dd>{Math.round(seller.count)}</dd>
            <dt>Part du CA</dt><dd>{totalSellersTTC > 0 ? ((seller.ttc / totalSellersTTC) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : 0} %</dd>
          </dl>
          <h3 style={{ fontSize: 13, margin: "18px 0 6px" }}>Dernières ventes</h3>
          <ul className="adat-list">
            {sellerSales.map((sale) => (
              <li key={sale._id} className="adat-hbar" style={{ gridTemplateColumns: "1fr auto" }}>
                <span>{sale["NOM DU CLIENT"]}<br /><span className="adat-mute">{fmtDate(sale["DATE DE VENTE"])} · {sale["DESIGNATION"] || "—"}</span></span>
                <b>{fmtCur(parseFloat(sale["MONTANT TTC"]) || 0)}</b>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}
