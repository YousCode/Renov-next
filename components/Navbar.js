"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";

import { logoutUser } from "../redux/reducers/authReducer";

// Icônes au trait, comme dans les autres CRM
const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  planning: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M9 2v4M15 2v4M8 14h2M14 14h2M8 17h2",
  clients: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  stats: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  admin: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export const Icon = ({ name, className = "w-[21px] h-[21px]" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

const NAV = [
  { name: "Accueil", path: "/dashboard", icon: "home", match: ["/dashboard"] },
  { name: "Planning", path: "/planning", icon: "planning", match: ["/planning", "/dates"] },
  { name: "Clients", path: "/explorer", icon: "clients", match: ["/explorer", "/search-client", "/all-sales", "/sales", "/file"] },
  { name: "Stats", path: "/statistics", icon: "stats", match: ["/statistics"] },
  { name: "Carte", path: "/map", icon: "map", match: ["/map"] },
];

const isActive = (pathname, item) => item.match.some((p) => pathname === p || pathname.startsWith(`${p}/`));

function RailLink({ item, active }) {
  return (
    <Link
      href={item.path}
      aria-current={active ? "page" : undefined}
      className={`relative w-[76px] flex flex-col items-center gap-1 py-2.5 rounded-xl text-[11px] tracking-[0.06em] uppercase transition-colors ${
        active ? "text-ink bg-soft" : "text-ink-3 hover:text-ink"
      }`}
    >
      {active && <span className="absolute -left-[6px] top-3 bottom-3 w-[2px] rounded bg-accent" />}
      <Icon name={item.icon} />
      {item.name}
    </Link>
  );
}

export const Navbar = () => {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.Auth.user);
  const isAdmin = user?.role === "admin";
  const router = useRouter();
  const pathname = usePathname() || "";
  const [moreOpen, setMoreOpen] = useState(false);

  // Échap ferme le menu « Plus »
  useEffect(() => {
    if (!moreOpen) return;
    const close = (e) => e.key === "Escape" && setMoreOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [moreOpen]);

  async function logout() {
    try {
      await axios.post("/api/auth/logout");
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      // vider l'utilisateur en mémoire, sinon la page de connexion renvoie au tableau de bord
      dispatch(logoutUser());
      router.replace("/");
    }
  }

  const extra = [
    ...(isAdmin ? [{ name: "Admin", path: "/admin/utilisateurs", icon: "admin", match: ["/admin"] }] : []),
    { name: "Compte", path: "/account", icon: "account", match: ["/account"] },
  ];

  return (
    <>
      {/* Ordinateur / tablette : barre verticale à gauche */}
      <nav
        className="app-rail hidden md:flex fixed left-0 top-0 bottom-0 z-40 w-[88px] flex-col items-center gap-1 py-5 bg-paper-2 border-r border-line-2 overflow-y-auto"
        aria-label="Navigation principale"
      >
        <Link href="/dashboard" className="mb-4 w-12 h-12 rounded-2xl bg-white border border-line-2 grid place-items-center overflow-hidden" title="Accueil">
          <img src="/logo.png" alt="Renov Habitat" className="w-[86%]" />
        </Link>
        {NAV.map((item) => (
          <RailLink key={item.path} item={item} active={isActive(pathname, item)} />
        ))}
        <div className="flex-1" />
        {extra.map((item) => (
          <RailLink key={item.path} item={item} active={isActive(pathname, item)} />
        ))}
        <button
          type="button"
          onClick={logout}
          className="w-[76px] flex flex-col items-center gap-1 py-2.5 rounded-xl text-[11px] tracking-[0.06em] uppercase text-ink-3 hover:text-bad transition-colors"
          title={user?.email ? `Déconnecter ${user.email}` : "Se déconnecter"}
        >
          <Icon name="logout" />
          Sortir
        </button>
      </nav>

      {/* Téléphone : barre d'onglets en bas */}
      <nav
        className="app-rail md:hidden fixed left-0 right-0 bottom-0 z-40 grid grid-cols-5 backdrop-blur border-t border-line-2 px-1 pt-1"
        style={{ paddingBottom: "calc(4px + env(safe-area-inset-bottom, 0px))", backgroundColor: "color-mix(in srgb, var(--bg2) 94%, transparent)" }}
        aria-label="Navigation principale"
      >
        {NAV.slice(0, 4).map((item) => {
          const active = isActive(pathname, item);
          return (
            <Link
              key={item.path}
              href={item.path}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[10.5px] tracking-[0.04em] uppercase ${
                active ? "text-accent" : "text-ink-3"
              }`}
            >
              <Icon name={item.icon} className="w-[22px] h-[22px]" />
              {item.name}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[10.5px] tracking-[0.04em] uppercase ${moreOpen ? "text-ink" : "text-ink-3"}`}
        >
          <Icon name="more" className="w-[22px] h-[22px]" />
          Plus
        </button>
      </nav>

      {/* Menu « Plus » sur téléphone */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-50" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            className="absolute left-3 right-3 panel p-2 shadow-xl"
            style={{ bottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}
            onClick={(e) => e.stopPropagation()}
          >
            {[NAV[4], ...extra].map((item) => (
              <Link
                key={item.path}
                href={item.path}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 px-3 py-3 rounded-lg text-ink hover:bg-soft"
              >
                <Icon name={item.icon} />
                {item.name === "Admin" ? "Administration" : item.name === "Compte" ? "Mon compte" : item.name}
              </Link>
            ))}
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-bad hover:bg-soft"
            >
              <Icon name="logout" />
              Se déconnecter
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
