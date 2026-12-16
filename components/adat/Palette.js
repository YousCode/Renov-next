"use client";

// Palette ⌘K du socle ADAT, branchée sur le CRM Renov :
// ouvrir une appli, aller au planning d'un jour (« demain », « 12/03 »), retrouver un client (API /api/ventes/search existante).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { AppIcon } from "./icons";
import { appPath, visibleApps } from "./preset";
import { canManageAccounts } from "@/utils/titulaires";
import { PALETTE_EVENT, openWallpaper } from "./events";
import { useOpen } from "./wins";

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// « aujourd'hui », « demain », « hier », « 12/03 », « 12/03/2026 », « 2026-03-12 », précédés ou non de « planning ».
export function parseDay(q) {
  const s = norm(q).replace(/^planning\s*(du|de|d')?\s*/, "");
  if (!s) return null;
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  const plus = (n) => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };
  if (/^(aujourd'?hui|auj|ajd)$/.test(s)) return plus(0);
  if (s === "demain") return plus(1);
  if (s === "apres-demain" || s === "apres demain") return plus(2);
  if (s === "hier") return plus(-1);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : base.getFullYear();
    const d = new Date(y, +m[2] - 1, +m[1], 12);
    if (d.getDate() === +m[1] && d.getMonth() === +m[2] - 1) return d;
  }
  return null;
}

const fdate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !isNaN(d) ? d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
};

export default function Palette() {
  const openApp = useOpen();
  const isAdmin = useSelector((s) => canManageAccounts(s.Auth?.user));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  // Résultats clients rangés par terme cherché : l'affichage ne garde que ceux du terme en cours.
  const [found, setFound] = useState({ q: "", items: [] });
  const term = q.trim();
  const wantsClients = open && term.length >= 2 && !parseDay(term);
  const clients = {
    items: wantsClients && found.q === term ? found.items : [],
    loading: wantsClients && found.q !== term,
  };
  const input = useRef(null);
  const list = useRef(null);

  const close = useCallback(() => { setOpen(false); setQ(""); setSel(0); }, []);

  // ⌘K / Ctrl+K partout, et ouverture depuis la barre de menus ou le bureau.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(PALETTE_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(PALETTE_EVENT, onOpen); };
  }, []);

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);

  // Recherche de clients : même route que l'écran « Chercher clients », lancée après une courte pause de frappe.
  useEffect(() => {
    if (!wantsClients) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/ventes/search?q=${encodeURIComponent(term)}`, { credentials: "include", signal: ctrl.signal });
        const data = r.ok ? await r.json() : { data: [] };
        setFound({ q: term, items: (data.data || []).slice(0, 8) });
      } catch (err) {
        if (err.name !== "AbortError") setFound({ q: term, items: [] });
      }
    }, 220);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [term, wantsClients]);

  const items = useMemo(() => {
    const out = [];
    const nq = norm(q);
    const day = parseDay(q);
    if (day) {
      const label = day.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      out.push({ grp: "Planning", key: "day", label: `Planning du ${label}`, hint: "Ouvrir", icon: { id: "p", c: "#e0a800", icon: "planning" }, go: `/dates/${iso(day)}` });
    }
    const apps = [{ id: "desktop", t: "Bureau", icon: "home", c: "#636366", path: "/dashboard" }, ...visibleApps(isAdmin).filter((a) => !a.dockOnly)];
    apps
      .filter((a) => !nq || norm(a.t).includes(nq))
      .forEach((a) => out.push({ grp: "Applis", key: "app-" + a.id, label: a.t, hint: "Appli", icon: a, go: appPath(a) }));
    if (nq && norm("Changer le fond d'écran").includes(nq)) {
      out.push({ grp: "Bureau", key: "wall", label: "Changer le fond d'écran", hint: "Réglage", icon: { id: "w", c: "#636366", icon: "layout" }, run: openWallpaper });
    }
    clients.items.forEach((s) => {
      const nom = [s["NOM DU CLIENT"], s.prenom].filter(Boolean).join(" ");
      out.push({
        grp: "Clients",
        key: "c-" + s._id,
        label: nom || "Client sans nom",
        hint: [s.VILLE, s["NUMERO BC"] && `BC ${s["NUMERO BC"]}`, fdate(s["DATE DE VENTE"])].filter(Boolean).join(" · "),
        icon: { id: "c", c: "#0a84ff", icon: "contacts" },
        go: `/file/details/${s._id}`,
      });
    });
    if (q.trim().length >= 2 && !day) {
      out.push({ grp: "Clients", key: "all", label: `Chercher « ${q.trim()} » dans tous les clients`, hint: "↵", icon: { id: "s", c: "#0a84ff", icon: "search" }, go: "/explorer" });
    }
    return out;
  }, [q, isAdmin, clients.items]);

  const cur = Math.min(sel, Math.max(items.length - 1, 0));
  useEffect(() => { list.current?.querySelector("li.on")?.scrollIntoView({ block: "nearest" }); }, [cur]);

  const go = (it) => { if (!it) return; close(); if (it.run) it.run(); else openApp(it.go); };

  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel(Math.min(cur + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel(Math.max(cur - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); go(items[cur]); }
  };

  if (!open) return null;
  let lastGrp = null;
  return (
    <div className="adat">
      <div className="adat-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
        <div className="adat-pal" role="dialog" aria-label="Rechercher">
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={onKey}
            placeholder="Client, téléphone, BC, ville… ou « planning demain »"
            aria-label="Rechercher"
            role="combobox"
            aria-expanded="true"
            aria-controls="adat-pal-list"
          />
          <ul ref={list} id="adat-pal-list" role="listbox">
            {items.map((it, i) => {
              const head = it.grp !== lastGrp ? <li key={"g-" + it.grp} className="grp" role="presentation">{it.grp}</li> : null;
              lastGrp = it.grp;
              return [
                head,
                <li
                  key={it.key}
                  role="option"
                  aria-selected={i === cur}
                  className={i === cur ? "on" : ""}
                  onPointerMove={() => setSel(i)}
                  onClick={() => go(it)}
                >
                  <span className="l"><AppIcon app={it.icon} /><span>{it.label}</span></span>
                  <small>{it.hint}</small>
                </li>,
              ];
            })}
            {clients.loading && <li className="grp" role="presentation">Recherche des clients…</li>}
            {!items.length && !clients.loading && <li className="grp" role="presentation">Aucun résultat</li>}
          </ul>
          <div className="foot">
            <span><kbd>↑</kbd> <kbd>↓</kbd> naviguer</span>
            <span><kbd>↵</kbd> ouvrir</span>
            <span><kbd>esc</kbd> fermer</span>
            <span style={{ marginLeft: "auto" }}>ADAT</span>
          </div>
        </div>
      </div>
    </div>
  );
}
