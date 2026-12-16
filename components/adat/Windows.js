"use client";

// Fenêtres ADAT : déplacer par la barre de titre, redimensionner par les bords, réduire dans le dock, agrandir.
// Placer dans une zone : la lâcher au bord ou dans un coin, ou sur la palette affichée en haut pendant le déplacement,
// ou choisir dans le menu « Placer » de la fenêtre. Chaque fenêtre contient un écran du CRM tel quel (même adresse, mêmes données).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { openPalette } from "./events";
import { Icon } from "./icons";
import { Loading } from "./ui";
import { closeAllWins, closeWin, focusWin, patchWin, useWins, winTitle } from "./wins";

const TOP = 30, GAP = 6, EDGE = 28, CORNER = 170, DOCK = 76, MINW = 340, MINH = 240;

const area = () => ({ l: GAP, t: TOP + GAP, r: window.innerWidth - GAP, b: window.innerHeight - DOCK });
function zoneAt(x, y) {
  const A = area();
  if (y <= TOP + 10) return x < CORNER ? "tl" : x > window.innerWidth - CORNER ? "tr" : "max";
  const L = x <= EDGE, R = x >= window.innerWidth - EDGE;
  if (!L && !R) return null;
  const s = L ? "l" : "r";
  return y < A.t + CORNER ? "t" + s : y > A.b - CORNER ? "b" + s : s;
}
function zoneRect(z) {
  const A = area(), g = GAP / 2, mw = (A.l + A.r) / 2, mh = (A.t + A.b) / 2;
  const [l, t, r, b] = {
    max: [A.l, A.t, A.r, A.b], l: [A.l, A.t, mw - g, A.b], r: [mw + g, A.t, A.r, A.b],
    tl: [A.l, A.t, mw - g, mh - g], tr: [mw + g, A.t, A.r, mh - g], bl: [A.l, mh + g, mw - g, A.b], br: [mw + g, mh + g, A.r, A.b],
  }[z];
  return { x: l, y: t, w: r - l, h: b - t };
}
const ZONES = [
  ["l", "Moitié gauche"], ["r", "Moitié droite"], ["tl", "Haut gauche"], ["tr", "Haut droite"],
  ["bl", "Bas gauche"], ["br", "Bas droite"], ["max", "Tout l'écran"],
];
const ZONE_NAME = Object.fromEntries(ZONES);
const Tile = ({ zone }) => <span className={`adat-tile ${zone}`} aria-hidden="true"><i /></span>;

// Palette de zones affichée pendant un déplacement : la zone sous le pointeur, s'il est dessus
const trayZone = (x, y) => {
  for (const t of document.querySelectorAll(".adat-tray [data-zone]")) {
    const b = t.getBoundingClientRect();
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return t.dataset.zone;
  }
  return null;
};

// Menu « Placer » d'une fenêtre
function Place({ snap, onPick }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    const blur = () => setOpen(false); // clic dans le contenu d'une fenêtre
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    window.addEventListener("blur", blur);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); window.removeEventListener("blur", blur); };
  }, [open]);
  const pick = (z) => { setOpen(false); onPick(z); };
  return (
    <div ref={box} className="adat-place">
      <button type="button" className="full" aria-label="Placer la fenêtre" title="Placer la fenêtre" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}><Icon name="layout" width={2} /></button>
      {open && (
        <div className="adat-places" role="menu" aria-label="Placer la fenêtre">
          {ZONES.map(([z, label]) => (
            <button key={z} type="button" role="menuitem" aria-current={snap === z || undefined} onClick={() => pick(z)}><Tile zone={z} />{label}</button>
          ))}
          <button type="button" role="menuitem" disabled={!snap} onClick={() => pick(null)}><Tile zone="free" />Taille d&apos;origine</button>
          <p>Ou glissez la fenêtre vers un bord ou un coin.</p>
        </div>
      )}
    </div>
  );
}

const css = (r) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const apply = (el, r) => Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });

function Win({ w, front, setDrag }) {
  const el = useRef(null);
  const title = winTitle(w);
  const rect = { x: w.x, y: w.y, w: w.w, h: w.h };

  const place = (zone) => {
    focusWin(w.id);
    if (zone) patchWin(w.id, { ...zoneRect(zone), snap: zone, pre: w.pre || rect });
    else if (w.pre) patchWin(w.id, { ...w.pre, snap: null, pre: null });
  };
  const toggleMax = () => place(w.snap ? null : "max");

  // Suivi du pointeur : le cadre bouge directement, l'état n'est enregistré qu'au relâchement.
  const track = (e, move, end) => {
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    document.body.classList.add("adat-moving");
    const onMove = (ev) => move(ev);
    const stop = (ev) => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", stop);
      target.removeEventListener("pointercancel", stop);
      document.body.classList.remove("adat-moving");
      end(ev);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", stop);
    target.addEventListener("pointercancel", stop);
  };

  const onBar = (e) => {
    if (e.button !== 0 || e.target.closest("button, a, .adat-places")) return;
    const sx = e.clientX, sy = e.clientY;
    let r = rect, dx = sx - w.x, moved = false, zone = null;
    const dy = sy - w.y;
    track(e, (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moved) {
        moved = true;
        setDrag({ zone: null });
        // Décoller une fenêtre aimantée : elle reprend sa taille, sous le pointeur.
        if (w.snap && w.pre) { dx = Math.max(60, Math.min(w.pre.w - 60, (dx / w.w) * w.pre.w)); r = { ...r, w: w.pre.w, h: w.pre.h }; }
      }
      r = { ...r, x: Math.max(-200, Math.min(window.innerWidth - 80, ev.clientX - dx)), y: Math.max(TOP, Math.min(window.innerHeight - 60, ev.clientY - dy)) };
      apply(el.current, r);
      const next = trayZone(ev.clientX, ev.clientY) || zoneAt(ev.clientX, ev.clientY);
      if (next !== zone) { zone = next; setDrag({ zone }); }
    }, (ev) => {
      setDrag(null);
      if (!moved) return;
      if (zone && ev.type === "pointerup") place(zone);
      else patchWin(w.id, { ...r, snap: null, pre: null });
    });
  };

  const onEdge = (side) => (e) => {
    if (e.button !== 0) return;
    focusWin(w.id);
    const sx = e.clientX, sy = e.clientY;
    let r = rect;
    track(e, (ev) => {
      const mx = ev.clientX - sx, my = ev.clientY - sy;
      r = { ...rect };
      if (side.includes("e")) r.w = Math.max(MINW, rect.w + mx);
      if (side.includes("s")) r.h = Math.max(MINH, rect.h + my);
      if (side.includes("w")) { r.w = Math.max(MINW, rect.w - mx); r.x = rect.x + rect.w - r.w; }
      apply(el.current, r);
    }, () => patchWin(w.id, { ...r, snap: null, pre: null }));
  };

  return (
    <section
      ref={el}
      className={`adat-win${front ? " front" : ""}${w.min ? " min" : ""}`}
      style={{ ...css(rect), zIndex: 100 + w.z }}
      role="dialog"
      aria-label={title}
      data-win={w.id}
      onPointerDown={() => focusWin(w.id)}
    >
      <div className="adat-wbar" onPointerDown={onBar} onDoubleClick={(e) => !e.target.closest("button, a") && toggleMax()}>
        <div className="dots">
          <button className="x" aria-label="Fermer" title="Fermer" onClick={() => closeWin(w.id)} />
          <button className="n" aria-label="Réduire" title="Réduire dans le dock" onPointerDown={(e) => e.stopPropagation()} onClick={() => patchWin(w.id, { min: true })} />
          <button className="z" aria-label="Agrandir" title="Agrandir" onClick={toggleMax} />
        </div>
        <h2>{title}</h2>
        <Place snap={w.snap} onPick={place} />
        <Link href={w.path} className="full" aria-label="Ouvrir en plein écran" title="Ouvrir en plein écran"><Icon name="expand" width={2} /></Link>
      </div>
      <div className="adat-wbody">
        {!w.ready && <Loading />}
        <iframe key={w.rev} src={w.src} title={title} onLoad={() => patchWin(w.id, { ready: true })} />
      </div>
      {["e", "s", "w", "se", "sw"].map((s) => <i key={s} className={`rz ${s}`} onPointerDown={onEdge(s)} aria-hidden="true" />)}
    </section>
  );
}

export default function Windows() {
  const wins = useWins();
  const router = useRouter();
  const [drag, setDrag] = useState(null); // { zone } pendant un déplacement

  // Messages des écrans ouverts en fenêtre (changement de page, clic, ⌘K, retour).
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== window.location.origin || !e.data?.adat) return;
      const frame = [...document.querySelectorAll(".adat-win iframe")].find((f) => f.contentWindow === e.source);
      const id = frame?.closest(".adat-win")?.dataset.win;
      if (!id) return;
      const { adat, path } = e.data;
      if (adat === "focus") focusWin(id);
      else if (adat === "close") closeWin(id);
      else if (adat === "palette") openPalette();
      else if (adat === "path") {
        if (path === "/dashboard") closeWin(id); // « Valider le planning » revient au bureau : on y est déjà
        else if (path === "/") { closeAllWins(); window.location.assign("/"); } // session expirée
        else patchWin(id, { path });
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  // Écran devenu trop petit (téléphone, fenêtre réduite) : garder les fenêtres attrapables.
  useEffect(() => {
    const onResize = () => wins.forEach((w) => {
      if (w.snap) patchWin(w.id, zoneRect(w.snap));
      else if (w.x > window.innerWidth - 80 || w.y > window.innerHeight - 60) patchWin(w.id, { x: Math.max(10, window.innerWidth - w.w - 10), y: 44 });
    });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [wins, router]);

  const top = wins.reduce((m, w) => (!w.min && w.z > m ? w.z : m), 0);
  return (
    <>
      {drag?.zone && <div className="adat-snap" style={css(zoneRect(drag.zone))} aria-hidden="true"><b>{ZONE_NAME[drag.zone]}</b></div>}
      {drag && (
        <div className="adat-tray" aria-hidden="true">
          {ZONES.map(([z]) => <span key={z} data-zone={z} className={drag.zone === z ? "on" : undefined}><Tile zone={z} /></span>)}
        </div>
      )}
      {wins.map((w) => <Win key={w.id} w={w} front={w.z === top} setDrag={setDrag} />)}
    </>
  );
}
