"use client";

// Coquille ADAT montée une seule fois dans app/layout.js : palette ⌘K et dock.
// La barre de menus est rendue par components/Navbar.js, déjà présent sur chaque écran.
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import Dock from "./Dock";
import Palette from "./Palette";

export default function OSShell() {
  const pathname = usePathname() || "/";
  const user = useSelector((s) => s.Auth?.user ?? null);
  // Écran de connexion : ni dock ni palette (aucune donnée accessible avant la session).
  if (pathname === "/" || !user) return null;
  return (
    <>
      <Palette />
      <Dock />
    </>
  );
}
