"use client";

import { useEffect, useState } from "react";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import Link from "next/link";
import { useSelector } from "react-redux";
import axios from "axios";
import { usePathname, useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBars,
  faXmark,
  faHouse,
  faCalendarDays,
  faMagnifyingGlass,
  faTableList,
  faChartPie,
  faMapLocationDot,
  faUser,
  faUsers,
  faArrowRightFromBracket,
  faChevronDown,
} from "@fortawesome/free-solid-svg-icons";

// Initiales et date du jour dupliquées ici volontairement : la navbar est aussi
// montée sur All sales et le planning, sans dépendre du reste du design system.
const initialsOf = (name = "", email = "") => {
  const src = (name || email.split("@")[0] || "").trim();
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "RH";
};
const localToday = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const NAV = [
  { name: "Accueil", href: "/dashboard", icon: faHouse, match: ["/dashboard"] },
  { name: "Planning", href: "planning", icon: faCalendarDays, match: ["/dates"] },
  { name: "Clients", href: "/explorer", icon: faMagnifyingGlass, match: ["/explorer", "/search-client"] },
  { name: "Ventes", href: "/all-sales", icon: faTableList, match: ["/all-sales", "/sales", "/file"] },
  { name: "Statistiques", href: "/statistics", icon: faChartPie, match: ["/statistics"] },
  { name: "Carte", href: "/map", icon: faMapLocationDot, match: ["/map"], isNew: true },
];

export const Navbar = () => {
  const user = useSelector((state) => state.Auth?.user ?? null);
  const isAdmin = user?.role === "admin";
  const router = useRouter();
  const pathname = usePathname() || "";
  const [mobileOpen, setMobileOpen] = useState(false);

  // Fermer le menu mobile à chaque changement de page
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }
  // Échap ferme le menu mobile
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => e.key === "Escape" && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const resolve = (href) => (href === "planning" ? `/dates/${localToday()}` : href);
  // Le planning s'ouvre toujours sur la date du navigateur (le rendu serveur peut être en UTC)
  const go = (item) => (e) => {
    if (item.href !== "planning" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.push(`/dates/${localToday()}`);
  };
  const isActive = (item) => item.match.some((m) => pathname === m || pathname.startsWith(`${m}/`));

  async function logout() {
    try {
      await axios.post("/api/auth/logout");
      router.push("/");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  const accountLinks = [
    { name: "Mon compte", href: "/account", icon: faUser },
    ...(isAdmin ? [{ name: "Utilisateurs", href: "/admin/utilisateurs", icon: faUsers }] : []),
  ];

  return (
    <nav className="rh-nav font-ui antialiased relative z-[1050] bg-rh-forest text-white">
      <div className="h-nav max-w-[1440px] mx-auto flex items-center gap-3 px-4 sm:px-6 bg-rh-forest">
        {/* Logo */}
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 shrink-0 rounded-lg pr-2 rh-focus"
          aria-label="Renove Habitat — accueil"
        >
          <img src="/logo.png" alt="" className="h-10 w-10 object-contain" />
          <span className="hidden sm:block leading-none">
            <span className="block font-display text-[19px] tracking-[0.01em]">Renove Habitat</span>
          </span>
        </Link>

        <span className="hidden lg:block h-6 w-px bg-white/15 mx-2" aria-hidden />

        {/* Navigation principale (desktop) */}
        <ul className="hidden lg:flex items-center gap-1 flex-1 min-w-0">
          {NAV.map((item) => {
            const active = isActive(item);
            return (
              <li key={item.name}>
                <Link
                  href={resolve(item.href)}
                  onClick={go(item)}
                  suppressHydrationWarning
                  aria-current={active ? "page" : undefined}
                  className={`group relative inline-flex items-center gap-2 h-9 px-3 rounded-lg text-[14px] font-medium transition-colors rh-focus ${
                    active ? "bg-white/[0.12] text-white" : "text-white/70 hover:text-white hover:bg-white/[0.06]"
                  }`}
                >
                  <FontAwesomeIcon
                    icon={item.icon}
                    className={`w-3.5 h-3.5 ${active ? "text-rh-leaf" : "text-white/45 group-hover:text-white/80"}`}
                  />
                  {item.name}
                  {item.isNew && (
                    <span className="ml-0.5 px-1.5 py-px rounded-full bg-rh-lemon text-rh-forest text-[10px] font-semibold leading-4">
                      Nouveau
                    </span>
                  )}
                  {active && (
                    <span className="absolute left-3 right-3 -bottom-[14px] h-[2px] rounded-full bg-rh-leaf" aria-hidden />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex-1 lg:hidden" />

        {/* Menu utilisateur */}
        <Menu as="div" className="relative hidden lg:block">
          <MenuButton className="flex items-center gap-2.5 h-10 pl-1 pr-2.5 rounded-full hover:bg-white/[0.08] transition-colors rh-focus data-[open]:bg-white/[0.12]">
            <span className="w-8 h-8 rounded-full bg-rh-lemon text-rh-forest grid place-items-center text-[12px] font-semibold">
              {initialsOf(user?.name, user?.email)}
            </span>
            <span className="text-[14px] font-medium max-w-[140px] truncate">{user?.name || "Mon compte"}</span>
            <FontAwesomeIcon icon={faChevronDown} className="w-2.5 h-2.5 text-white/60" />
          </MenuButton>
          <MenuItems
            anchor={{ to: "bottom end", gap: 8 }}
            transition
            className="z-[1200] w-64 rounded-xl bg-white text-rh-ink shadow-pop ring-1 ring-rh-line p-1.5 font-ui focus:outline-none origin-top-right transition duration-150 ease-out data-[closed]:opacity-0 data-[closed]:scale-95"
          >
            <div className="px-3 py-2.5 mb-1 border-b border-rh-line">
              <p className="text-sm font-semibold truncate">{user?.name || "Utilisateur"}</p>
              {user?.email && <p className="text-[12px] text-rh-muted truncate">{user.email}</p>}
            </div>
            {accountLinks.map((l) => (
              <MenuItem key={l.href}>
                <Link
                  href={l.href}
                  className="flex items-center gap-3 px-3 h-9 rounded-lg text-sm data-[focus]:bg-rh-canvas"
                >
                  <FontAwesomeIcon icon={l.icon} className="w-3.5 h-3.5 text-rh-muted" />
                  {l.name}
                </Link>
              </MenuItem>
            ))}
            <MenuItem>
              <button
                onClick={logout}
                className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm text-rh-danger data-[focus]:bg-[#fdf2f2]"
              >
                <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-3.5 h-3.5" />
                Se déconnecter
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>

        {/* Bouton menu mobile */}
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-expanded={mobileOpen}
          aria-controls="rh-mobile-nav"
          aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
          className="lg:hidden w-10 h-10 grid place-items-center rounded-lg hover:bg-white/10 rh-focus"
        >
          <FontAwesomeIcon icon={mobileOpen ? faXmark : faBars} className="w-5 h-5" />
        </button>
      </div>

      {/* Menu mobile */}
      {mobileOpen && (
        <>
          <button
            aria-hidden
            tabIndex={-1}
            className="lg:hidden fixed inset-0 -z-10 bg-rh-ink/40 backdrop-blur-[2px] cursor-default"
            onClick={() => setMobileOpen(false)}
          />
          <div
            id="rh-mobile-nav"
            className="lg:hidden absolute inset-x-0 top-16 bg-rh-forest border-t border-white/10 shadow-pop px-4 pb-5 pt-3 max-h-[calc(100dvh-4rem)] overflow-y-auto"
          >
            <ul className="grid gap-1">
              {NAV.map((item) => {
                const active = isActive(item);
                return (
                  <li key={item.name}>
                    <Link
                      href={resolve(item.href)}
                      onClick={go(item)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 h-12 px-3 rounded-xl text-[15px] font-medium rh-focus ${
                        active ? "bg-white/[0.12] text-white" : "text-white/80 hover:bg-white/[0.06]"
                      }`}
                    >
                      <FontAwesomeIcon icon={item.icon} className={`w-4 h-4 ${active ? "text-rh-leaf" : "text-white/50"}`} />
                      {item.name}
                      {item.isNew && (
                        <span className="px-1.5 py-px rounded-full bg-rh-lemon text-rh-forest text-[10px] font-semibold leading-4">
                          Nouveau
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="flex items-center gap-3 px-3 mb-2">
                <span className="w-9 h-9 rounded-full bg-rh-lemon text-rh-forest grid place-items-center text-[13px] font-semibold">
                  {initialsOf(user?.name, user?.email)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{user?.name || "Utilisateur"}</p>
                  {user?.email && <p className="text-[12px] text-white/60 truncate">{user.email}</p>}
                </div>
              </div>
              {accountLinks.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] text-white/80 hover:bg-white/[0.06] rh-focus"
                >
                  <FontAwesomeIcon icon={l.icon} className="w-4 h-4 text-white/50" />
                  {l.name}
                </Link>
              ))}
              <button
                onClick={logout}
                className="w-full flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] text-[#ffb4b4] hover:bg-white/[0.06] rh-focus"
              >
                <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-4 h-4" />
                Se déconnecter
              </button>
            </div>
          </div>
        </>
      )}
    </nav>
  );
};

export default Navbar;
