"use client";

// Bureau ADAT de Renov Habitat : applis à gauche, horloge au centre, widgets à droite.
// Données lues sur la route existante GET /api/ventes?month=&year= (aucune modification du back).
import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { canManageAccounts } from "@/utils/titulaires";
import MenuBar from "./MenuBar";
import { AppIcon } from "./icons";
import { appPath, visibleApps } from "./preset";
import { isEmbedded, openPalette } from "./events";
import { DeskMenuItems, placeItems, useDesk } from "./desk";
import { AppLink, useOpen } from "./wins";
import Windows from "./Windows";
import { putPhoto } from "./wallpaper";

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

// Déplacer icônes, widgets et horloge. Au premier déplacement d'un groupe, les autres éléments du groupe
// sont figés là où ils sont : rien ne saute, seul l'élément tiré bouge.
function useDeskDrag(uid) {
  return (e) => {
    if (e.button !== 0 || window.innerWidth <= 760) return;
    const el = e.target.closest("[data-drag]");
    if (!el || e.target.closest("input, select, textarea")) return;
    const sx = e.clientX, sy = e.clientY;
    const start = el.getBoundingClientRect();
    let moving = false;
    const onMove = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moving) {
        if (Math.hypot(dx, dy) < 5) return;
        moving = true;
        el.classList.add("dragging");
        document.body.classList.add("adat-moving");
      }
      el.style.transform = `translate(${dx}px, ${dy}px)${el.classList.contains("adat-hello") && !el.classList.contains("free-item") ? " translateX(-50%)" : ""}`;
    };
    const stop = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      if (!moving) return;
      // Le relâchement ne doit pas ouvrir l'appli qu'on vient de déplacer.
      const swallow = (c) => { c.preventDefault(); c.stopPropagation(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      const [group] = el.dataset.drag.split(":");
      const snap = (v) => Math.round(v / 8) * 8;
      const pos = {};
      document.querySelectorAll(`[data-drag^="${group}:"]`).forEach((o) => {
        if (o === el) return;
        const r = o.getBoundingClientRect();
        pos[o.dataset.drag] = [Math.round(r.left), Math.round(r.top)];
      });
      const x = start.left + ev.clientX - sx, y = start.top + ev.clientY - sy;
      pos[el.dataset.drag] = [
        Math.max(0, Math.min(window.innerWidth - start.width, snap(x))),
        Math.max(34, Math.min(window.innerHeight - 120, snap(y))),
      ];
      el.classList.remove("dragging");
      document.body.classList.remove("adat-moving");
      el.style.transform = "";
      if (ev.type === "pointerup") placeItems(uid, pos);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };
}

function CalendarWidget({ view, setView, byDay, todayKey, drag }) {
  const open = useOpen();
  const first = new Date(Date.UTC(view.y, view.m, 1));
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // semaine qui commence le lundi
  const label = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
  const shift = (n) => setView(({ y, m }) => { const d = new Date(Date.UTC(y, m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  return (
    <section {...drag} aria-label="Calendrier du planning">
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
              onClick={() => open(`/dates/${k}`)}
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
  // Dans une fenêtre, « revenir au bureau » ferme la fenêtre : ne pas dessiner un bureau dans le bureau.
  const [embedded] = useState(isEmbedded);
  return embedded ? null : <Desk />;
}

function Desk() {
  const open = useOpen();
  const [ctx, setCtx] = useState(null);
  const user = useSelector((s) => s.Auth?.user ?? null);
  const isAdmin = canManageAccounts(user);
  const uid = user?._id;
  const desk = useDesk(uid);
  const onDrag = useDeskDrag(uid);
  // Attributs d'un élément déplaçable : sa clé, et sa position si elle a été choisie.
  const drag = (key, className) => {
    const p = desk.pos[key];
    return { "data-drag": key, className: `${className}${p ? " free-item" : ""}`, style: p ? { "--x": `${p[0]}px`, "--y": `${p[1]}px` } : undefined };
  };
  const free = (group) => (Object.keys(desk.pos).some((k) => k.startsWith(group + ":")) ? " free" : "");
  const shown = (id) => !desk.hidden.includes(id);

  useEffect(() => {
    if (!ctx) return;
    const onDown = (e) => { if (!e.target.closest?.(".adat-menu")) setCtx(null); };
    const onKey = (e) => e.key === "Escape" && setCtx(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [ctx]);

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
        <div
          className="adat-desk"
          onPointerDown={onDrag}
          onDragStart={(e) => e.preventDefault()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) putPhoto(uid, f); }}
          onContextMenu={(e) => {
            e.preventDefault();
            setCtx({ x: Math.min(e.clientX, window.innerWidth - 262), y: Math.min(e.clientY, window.innerHeight - 340) });
          }}
        >
          {shown("clock") && <div {...drag("clock:hello", "adat-hello")}>
            <div className="tm" suppressHydrationWarning>
              {now ? now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : " "}
            </div>
            <div className="dt" suppressHydrationWarning>
              {now ? now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : " "}
            </div>
            <div className="hi">{user?.name ? `Bonjour ${user.name}` : "Bienvenue"}</div>
          </div>}

          <nav className={`adat-icons${free("icon")}`} aria-label="Applis">
            {apps.map((a) => (
              <AppLink key={a.id} href={appPath(a)} {...drag(`icon:${a.id}`, "adat-icon")}>
                <AppIcon app={a} />
                <span className="lb">{a.t}</span>
              </AppLink>
            ))}
            <button {...drag("icon:search", "adat-icon")} onClick={() => openPalette()}>
              <AppIcon app={{ c: "#1d1d1f", icon: "search" }} />
              <span className="lb">Rechercher</span>
            </button>
          </nav>

          <aside className={`adat-wcol${free("widget")}`} aria-label="Widgets">
            {shown("day") && <section {...drag("widget:day", "adat-wg")} aria-label="Planning du jour">
              <header>
                <h3>Planning · aujourd’hui</h3>
                <AppLink className="adat-ib" href={`/dates/${todayKey}`}>Ouvrir</AppLink>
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
                  <button key={s._id} className="adat-wev" onClick={() => open(`/file/details/${s._id}`)}>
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
            </section>}

            {shown("cal") && <CalendarWidget view={view} setView={setView} byDay={byDay} todayKey={todayKey} drag={drag("widget:cal", "adat-wg")} />}

            {shown("month") && <section {...drag("widget:month", "adat-wg")} aria-label={`Chiffre d'affaires de ${monthLabel}`}>
              <header>
                <h3 style={{ textTransform: "capitalize" }}>{monthLabel} · ventes</h3>
                <AppLink className="adat-ib" href="/statistics">Stats</AppLink>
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
            </section>}
          </aside>
        </div>
        <Windows />
        {ctx && (
          <div className="adat-menu" role="menu" aria-label="Bureau" style={{ left: ctx.x, top: ctx.y }}>
            <DeskMenuItems uid={uid} onDone={() => setCtx(null)} />
          </div>
        )}
      </main>
    </>
  );
}
