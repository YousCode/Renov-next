"use client";

// Coquille ADAT montée une seule fois dans app/layout.js : palette ⌘K, dock et fond d'écran.
// La barre de menus est rendue par components/Navbar.js, déjà présent sur chaque écran.
// Dans une fenêtre du bureau, l'écran n'a ni dock ni palette : il prévient le bureau de ce qui s'y passe.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { isEmbedded, notePath, tellDesk } from "./events";
import Dock from "./Dock";
import Palette from "./Palette";
import Wallpaper from "./wallpaper";

function useDeskLink(pathname) {
  useEffect(() => {
    if (!isEmbedded()) return;
    notePath();
    tellDesk("path", { path: pathname });
  }, [pathname]);
  useEffect(() => {
    if (!isEmbedded()) return;
    const onDown = () => tellDesk("focus");
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); tellDesk("palette"); }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey); };
  }, []);
}

export default function OSShell() {
  const pathname = usePathname() || "/";
  const user = useSelector((s) => s.Auth?.user ?? null);
  useDeskLink(pathname);
  // Écran de connexion : ni dock ni palette (aucune donnée accessible avant la session).
  // user n'est connu qu'après le chargement : isEmbedded est donc toujours lu côté navigateur.
  if (pathname === "/" || !user || isEmbedded()) return null;
  return (
    <>
      <Wallpaper uid={user._id} />
      <Palette />
      <Dock />
    </>
  );
}
