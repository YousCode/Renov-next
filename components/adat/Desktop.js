"use client";

// Bureau ADAT de Renov Habitat : applis à gauche, horloge au centre, widgets à droite.
// Données lues sur la route existante GET /api/ventes?month=&year= (aucune modification du back).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import MenuBar from "./MenuBar";
import { AppIcon } from "./icons";
import { PRESET, appPath, visibleApps } from "./preset";
import { openPalette } from "./events";

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const eur = (n) => (Math.round(+n || 0)).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
// Les rendez-vous sont enregistrés en UTC (même lecture que le planning).
const dayKey = (v) => { const d = new Date(v); return isNaN(d) ? "" : d.toISOString().split("T")[0]; };
const hour = (v) => new Date(v).toLocaleTimeString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
const isCancelled = (s) => norm(s.ETAT) === "annule";

function useNow(every = 1000) {
  const [now, setNow] = useState(null);
  useEffect(() => { const tick = () => setNow(new Date()); tick(); const t = setInterval(tick, every); return () => clearInterval(t); }, [every]);
  return now;
}

function useMonthSales(year, month) {
  const [state, setState] = useState({ key: null, sales: [], error: false });
  const key = `${year}-${month}`;
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/ventes?month=${month}&year=${year}`, { credentials: "include", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setState({ key, sales: d.data || [], error: false }))
      .catch((e) => e.name !== "AbortError" && setState({ key, sales: [], error: true }));
    return () => ctrl.abort();
  }, [year, month, key]);
  return { ...state, loading: state.key !== key };
}

function CalendarWidget({ view, setView, byDay, todayKey }) {
  const router = useRouter();
  const first = new Date(Date.UTC(view.y, view.m, 1));
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // semaine qui commence le lundi
  const label = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const shift = (n) => setView(({ y, m }) => { const d = new Date(Date.UTC(y, m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  return (
    <section className="adat-wg" aria-label="Calendrier du planning">
      <header>
        <span className="adat-mon">{label}</span>
        <span style={{ display: "flex", gap: 4 }}>
          <button className="adat-ib" onClick={() => shift(-1)} aria-label="Mois précédent">‹</button>
          <button className="adat-ib" onClick={() => { const d = new Date(); setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() }); }}>Auj.</button>
          <button className="adat-ib" onClick={() => shift(1)} aria-label="Mois suivant">›</button>
        </span>
      </header>
      <div className="adat-cal">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <b key={i}>{d}</b>)}
        {Array.from({ length: offset }, (_, i) => <span key={"e" + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const k = `${view.y}-${String(view.m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
          const n = byDay[k]?.length || 0;
          return (
            <button
              key={k}
              className={`adat-cd${k === todayKey ? " today" : ""}`}
              onClick={() => router.push(`/dates/${k}`)}
              aria-label={`Planning du ${i + 1}${n ? `, ${n} rendez-vous` : ""}`}
              title={n ? `${n} rendez-vous` : "Ouvrir le planning"}
            >
              {i + 1}
              {n > 0 && <i />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function Desktop() {
  const router = useRouter();
  const user = useSelector((s) => s.Auth?.user ?? null);
  const isAdmin = user?.role === "admin";
  const now = useNow(1000);
  const [view, setView] = useState(() => { const d = new Date(); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const { sales, loading, error } = useMonthSales(view.y, view.m);
  const todayKey = new Date().toISOString().split("T")[0];
  const apps = visibleApps(isAdmin).filter((a) => !a.dockOnly);

  const byDay = useMemo(() => {
    const out = {};
    sales.forEach((s) => { const k = dayKey(s["DATE DE VENTE"]); (out[k] ||= []).push(s); });
    return out;
  }, [sales]);

  const isCurrentMonth = todayKey.startsWith(`${view.y}-${String(view.m + 1).padStart(2, "0")}`);
  const today = (byDay[todayKey] || []).slice().sort((a, b) => new Date(a["DATE DE VENTE"]) - new Date(b["DATE DE VENTE"]));

  const month = useMemo(() => {
    const ok = sales.filter((s) => !isCancelled(s));
    const ttc = ok.reduce((t, s) => t + (parseFloat(s["MONTANT TTC"]) || 0), 0);
    const ht = ok.reduce((t, s) => t + (parseFloat(s["MONTANT HT"]) || 0), 0);
    const sellers = {};
    ok.forEach((s) => {
      const names = String(s.VENDEUR || "").split("/").map((v) => v.trim()).filter(Boolean);
      names.forEach((n) => { const k = n.toLowerCase(); sellers[k] = (sellers[k] || 0) + (parseFloat(s["MONTANT TTC"]) || 0) / names.length; });
    });
    const top = Object.entries(sellers).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return { count: ok.length, cancelled: sales.length - ok.length, ttc, ht, top, max: top[0]?.[1] || 1 };
  }, [sales]);

  const monthLabel = new Date(Date.UTC(view.y, view.m, 1)).toLocaleDateString("fr-FR", { month: "long", timeZone: "UTC" });

  return (
    <>
      <MenuBar fixed />
      <main className="adat">
        <div className="adat-desk" style={{ backgroundImage: `url('${PRESET.wallpaper}')` }}>
          <div className="adat-hello">
            <div className="tm" suppressHydrationWarning>
              {now ? now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : " "}
            </div>
            <div className="dt" suppressHydrationWarning>
              {now ? now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : " "}
            </div>
            <div className="hi">{user?.name ? `Bonjour ${user.name}` : "Bienvenue"}</div>
          </div>

          <nav className="adat-icons" aria-label="Applis">
            {apps.map((a) => (
              <Link key={a.id} href={appPath(a)} className="adat-icon">
                <AppIcon app={a} />
                <span className="lb">{a.t}</span>
              </Link>
            ))}
            <button className="adat-icon" onClick={() => openPalette()}>
              <AppIcon app={{ c: "#1d1d1f", icon: "search" }} />
              <span className="lb">Rechercher</span>
            </button>
          </nav>

          <aside className="adat-wcol" aria-label="Widgets">
            <section className="adat-wg" aria-label="Planning du jour">
              <header>
                <h3>Planning · aujourd’hui</h3>
                <Link className="adat-ib" href={`/dates/${todayKey}`}>Ouvrir</Link>
              </header>
              {!isCurrentMonth ? (
                <p className="mute">Revenez au mois en cours pour voir la journée.</p>
              ) : loading ? (
                <p className="mute">Chargement…</p>
              ) : error ? (
                <p className="mute">Planning indisponible pour le moment.</p>
              ) : today.length === 0 ? (
                <p className="mute">Aucun rendez-vous aujourd’hui.</p>
              ) : (
                today.slice(0, 6).map((s) => (
                  <button key={s._id} className="adat-wev" onClick={() => router.push(`/file/details/${s._id}`)}>
                    <span className="h">{hour(s["DATE DE VENTE"])}</span>
                    <span className={`br${isCancelled(s) ? " x" : ""}`} />
                    <span style={{ minWidth: 0 }}>
                      {s["NOM DU CLIENT"] || "Sans nom"}
                      <small>{[s.VILLE, s.VENDEUR].filter(Boolean).join(" · ") || "—"}</small>
                    </span>
                  </button>
                ))
              )}
              {isCurrentMonth && today.length > 6 && <p className="mute">+ {today.length - 6} autres rendez-vous</p>}
            </section>

            <CalendarWidget view={view} setView={setView} byDay={byDay} todayKey={todayKey} />

            <section className="adat-wg" aria-label={`Chiffre d'affaires de ${monthLabel}`}>
              <header>
                <h3 style={{ textTransform: "capitalize" }}>{monthLabel} · ventes</h3>
                <Link className="adat-ib" href="/statistics">Stats</Link>
              </header>
              <div className="big">{loading ? "…" : eur(month.ttc)}</div>
              <div className="row"><small>Ventes</small><b>{loading ? "…" : month.count}</b></div>
              <div className="row"><small>CA HT</small><b>{loading ? "…" : eur(month.ht)}</b></div>
              {month.cancelled > 0 && <div className="row"><small>Annulées</small><b>{month.cancelled}</b></div>}
              {month.top.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  {month.top.map(([n, v]) => (
                    <div key={n} className="adat-fun">
                      <span>{n}</span>
                      <span className="adat-bar2"><i style={{ width: `${Math.max(4, (v / month.max) * 100)}%` }} /></span>
                      <b>{eur(v)}</b>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}
