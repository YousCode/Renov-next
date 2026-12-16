"use client";

// Disposition du bureau : fond d'écran, position des icônes, des widgets et de l'horloge, widgets masqués.
// Mémorisée par utilisateur dans le navigateur (aucune donnée envoyée au serveur).
import { useSyncExternalStore } from "react";
import { openWallpaper } from "./events";
import { focusWin, useWins, winTitle } from "./wins";

const EMPTY = { pos: {}, hidden: [], wall: "maison" };
export const WIDGETS = [["day", "Planning du jour"], ["cal", "Calendrier"], ["month", "Ventes du mois"], ["clock", "Horloge"]];

const cache = new Map();
const subs = new Set();
const keyOf = (uid) => `adat-bureau-${uid || "invite"}`;

function read(uid) {
  const k = keyOf(uid);
  if (!cache.has(k)) {
    let v = EMPTY;
    try { v = { ...EMPTY, ...JSON.parse(localStorage.getItem(k) || "{}") }; } catch { /* disposition illisible : celle d'origine */ }
    cache.set(k, v);
  }
  return cache.get(k);
}
function write(uid, v) {
  cache.set(keyOf(uid), v);
  try { localStorage.setItem(keyOf(uid), JSON.stringify(v)); } catch { /* stockage plein ou bloqué : valable jusqu'au rechargement */ }
  subs.forEach((f) => f());
}

export const useDesk = (uid) => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => read(uid), () => EMPTY);
export const placeItems = (uid, pos) => { const d = read(uid); write(uid, { ...d, pos: { ...d.pos, ...pos } }); };
export const resetDesk = (uid) => write(uid, { ...EMPTY, wall: read(uid).wall });
export const setWall = (uid, wall) => write(uid, { ...read(uid), wall });
export const toggleWidget = (uid, id) => {
  const d = read(uid);
  write(uid, { ...d, hidden: d.hidden.includes(id) ? d.hidden.filter((x) => x !== id) : [...d.hidden, id] });
};

// Contenu commun au clic droit sur le bureau et au menu « Bureau » de la barre.
export function DeskMenuItems({ uid, onDone }) {
  const desk = useDesk(uid);
  const wins = useWins();
  return (
    <>
      <button role="menuitem" onClick={() => { onDone(); openWallpaper(); }}><span>Changer le fond d&apos;écran…</span></button>
      <hr />
      <div className="lab">Widgets</div>
      {WIDGETS.map(([id, label]) => (
        <button key={id} role="menuitemcheckbox" aria-checked={!desk.hidden.includes(id)} onClick={() => toggleWidget(uid, id)}>
          <span className="ck" style={{ flex: "none" }}>{desk.hidden.includes(id) ? "" : "✓"}</span><span>{label}</span>
        </button>
      ))}
      <hr />
      <button role="menuitem" onClick={() => { resetDesk(uid); onDone(); }}><span>Remettre le bureau en ordre</span></button>
      {wins.length > 0 && (
        <>
          <hr />
          <div className="lab">Fenêtres</div>
          {wins.map((w) => (
            <button key={w.id} role="menuitem" onClick={() => { focusWin(w.id); onDone(); }}><span>{winTitle(w)}</span>{w.min && <kbd>réduite</kbd>}</button>
          ))}
        </>
      )}
    </>
  );
}
