"use client";

// Vente copiée depuis « Toutes les ventes », à coller dans le planning. Gardée le temps de la session, partagée entre fenêtres ADAT.
import { useMemo, useSyncExternalStore } from "react";

const KEY = "adat-vente-copiee";
const clean = (t) => String(t || "").replace(/\r/g, "").trim();

export function keepCopiedSale(sale, text) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ sale, text: clean(text) })); } catch { /* stockage indisponible */ }
}

const subscribe = (cb) => {
  window.addEventListener("storage", cb);
  window.addEventListener("focus", cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener("focus", cb); };
};
const read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };

export function useCopiedSale() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    if (!raw) return null;
    const { sale, text } = JSON.parse(raw);
    return { sale, matches: (pasted) => clean(pasted) === text };
  }, [raw]);
}
