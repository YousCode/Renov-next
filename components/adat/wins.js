"use client";

// Fenêtres du bureau ADAT : liste partagée entre le bureau, le dock, la barre de menus et la palette.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { appForPath } from "./preset";

const EMPTY = [];
let wins = EMPTY;
let z = 0;
let seq = 0;
const subs = new Set();
const emit = (next) => { wins = next; subs.forEach((f) => f()); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

export const useWins = () => useSyncExternalStore(subscribe, () => wins, () => EMPTY);
export const patchWin = (id, data) => emit(wins.map((w) => (w.id === id ? { ...w, ...data } : w)));
export const closeWin = (id) => emit(wins.filter((w) => w.id !== id));
export const closeAllWins = () => emit(EMPTY);
export const focusWin = (id) => {
  const w = wins.find((x) => x.id === id);
  if (w && (w.z !== z || w.min)) patchWin(id, { z: ++z, min: false });
};

const SIZES = { planning: [1060, 640], clients: [760, 560], ventes: [1180, 680], stats: [1080, 700], carte: [1000, 640], compte: [720, 520], equipe: [1020, 600] };

const keyOf = (path) => (path.startsWith("/dates/") ? "planning" : path);

export function openWin(path) {
  const key = keyOf(path);
  const found = wins.find((w) => keyOf(w.path) === key);
  if (found) {
    // Même fenêtre, autre jour du planning : recharger sur la date demandée.
    if (found.path !== path) patchWin(found.id, { src: path, path, rev: found.rev + 1, ready: false });
    return focusWin(found.id);
  }
  const app = appForPath(path);
  const [sw, sh] = SIZES[app?.id] || [900, 600];
  const n = wins.length % 6;
  const w = Math.min(sw, window.innerWidth - 40);
  const h = Math.min(sh, window.innerHeight - 130);
  emit([...wins, {
    id: `w${++seq}`, src: path, path, rev: 0, ready: false, min: false, snap: null, pre: null, z: ++z, w, h,
    x: Math.max(10, Math.min(130 + n * 28, window.innerWidth - w - 10)), y: 44 + n * 26,
  }]);
}

export function winTitle(w) {
  const day = /^\/dates\/(\d{4}-\d{2}-\d{2})/.exec(w.path);
  if (day) return `Planning · ${new Date(`${day[1]}T00:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}`;
  if (w.path.startsWith("/file/")) return "Fiche de pose";
  if (w.path.startsWith("/sales/edit/")) return "Modifier la vente";
  return appForPath(w.path)?.t || "Renov Habitat";
}

// Depuis le bureau, sur un écran assez large, une appli s'ouvre en fenêtre ; ailleurs, en plein écran.
export function useOpen() {
  const router = useRouter();
  const onDesk = usePathname() === "/dashboard";
  const inWin = (path) => onDesk && path !== "/dashboard" && window.innerWidth > 760;
  return (path, e) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
    if (inWin(path)) { e?.preventDefault(); openWin(path); }
    else if (!e) router.push(path);
  };
}

export function AppLink({ href, onClick, ...rest }) {
  const open = useOpen();
  return <Link href={href} draggable={false} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) open(href, e); }} {...rest} />;
}
