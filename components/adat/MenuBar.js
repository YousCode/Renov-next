"use client";

// Barre de menus ADAT : remplace l'ancienne barre verte sur tous les écrans (via components/Navbar.js).
// Nom de l'appli active en gras, menus Aller et utilisateur, recherche ⌘K, horloge.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { canManageAccounts } from "@/utils/titulaires";
import axios from "axios";
import { logoutUser } from "@/redux/reducers/authReducer";
import { Icon } from "./icons";
import { PRESET, appForPath, appPath, visibleApps } from "./preset";
import { openPalette } from "./events";
import { DeskMenuItems } from "./desk";
import { AppLink, closeAllWins } from "./wins";

const initials = (s) =>
  String(s || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const noop = () => () => {};

function useClock() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function MenuBar({ fixed = false }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const dispatch = useDispatch();
  const user = useSelector((s) => s.Auth?.user ?? null);
  const isAdmin = canManageAccounts(user);
  // Menu ouvert : son nom, sa position et l'écran où il a été ouvert (il se ferme quand l'écran change).
  const [open, setOpen] = useState(null);
  const menu = open && open.path === pathname ? open.id : null;
  const setMenu = (v) => setOpen(v);
  const isMac = useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => true
  );
  const bar = useRef(null);
  const now = useClock();
  const current = appForPath(pathname);
  const apps = visibleApps(isAdmin).filter((a) => !a.dockOnly);

  // Fermer le menu ouvert au clic ailleurs, à Échap et au changement d'écran.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e) => {
      if (!e.target.closest?.(".adat-menu") && !bar.current?.contains(e.target)) setMenu(null);
    };
    const onKey = (e) => e.key === "Escape" && setMenu(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const logout = async () => {
    setMenu(null);
    try {
      await axios.post("/api/auth/logout");
    } catch (error) {
      console.error("Logout failed:", error);
    }
    // Vider l'utilisateur : sinon l'écran de connexion renvoie aussitôt vers le bureau.
    closeAllWins();
    dispatch(logoutUser());
    router.push("/");
  };

  const toggle = (id) => (e) => {
    e.stopPropagation();
    const left = e.currentTarget.getBoundingClientRect().left;
    setOpen((o) => (o && o.id === id && o.path === pathname ? null : { id, left, path: pathname }));
  };
  const left = () => open?.left ?? 8;
  const mod = isMac ? "⌘" : "Ctrl ";

  const clock = now
    ? now.toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <div className={`adat adat-mbwrap${fixed ? " fixed" : ""}`}>
      <nav ref={bar} className="adat-mb" aria-label="Barre de menus">
        <button className="m brand" data-menu="brand" aria-expanded={menu === "brand"} aria-haspopup="menu" onClick={toggle("brand")}>
          <img src={PRESET.logo} alt="" />
          <span className="hide-sm">{PRESET.brand}</span>
        </button>
        <button className="m app" data-menu="app" aria-expanded={menu === "app"} aria-haspopup="menu" onClick={toggle("app")}>
          {current ? current.t : "Bureau"}
        </button>
        <button className="m hide-sm" data-menu="go" aria-expanded={menu === "go"} aria-haspopup="menu" onClick={toggle("go")}>
          Aller
        </button>
        <span className="sp" />
        <button className="m" onClick={() => openPalette()} aria-label="Rechercher">
          <Icon name="search" width={2} />
          <span className="kbd hide-sm">{mod}K</span>
        </button>
        {user && (
          <button className="m" data-menu="user" aria-expanded={menu === "user"} aria-haspopup="menu" onClick={toggle("user")} aria-label={`Utilisateur : ${user.name || user.email}`}>
            <span className="adat-av">{initials(user.name || user.email)}</span>
            <span className="hide-sm">{user.name || user.email}</span>
          </button>
        )}
        <span className="clk hide-sm" suppressHydrationWarning>{clock}</span>
      </nav>

      {menu === "brand" && (
        <div className="adat-menu" role="menu" style={{ left: left() }}>
          <div className="lab">{PRESET.brand} · CRM sur mesure {PRESET.os}</div>
          <AppLink onClick={() => setMenu(null)} role="menuitem" href="/dashboard"><span>Bureau</span></AppLink>
          <button role="menuitem" onClick={() => { setMenu(null); openPalette(); }}><span>Rechercher…</span><kbd>{mod}K</kbd></button>
          <hr />
          <AppLink onClick={() => setMenu(null)} role="menuitem" href="/account"><span>Mon compte</span></AppLink>
          {isAdmin && <AppLink onClick={() => setMenu(null)} role="menuitem" href="/admin/utilisateurs"><span>Utilisateurs</span></AppLink>}
          <hr />
          <button role="menuitem" onClick={logout}><span>Se déconnecter</span></button>
        </div>
      )}

      {menu === "app" && (
        <div className="adat-menu" role="menu" style={{ left: left() }}>
          {pathname === "/dashboard" ? <DeskMenuItems uid={user?._id} onDone={() => setMenu(null)} /> : (
            <>
              {current?.id === "planning" && (
                <>
                  <div className="lab">Planning</div>
                  <AppLink onClick={() => setMenu(null)} role="menuitem" href={appPath(current)}><span>Aujourd’hui</span></AppLink>
                  <hr />
                </>
              )}
              <AppLink onClick={() => setMenu(null)} role="menuitem" href="/dashboard"><span>Revenir au bureau</span></AppLink>
              <button role="menuitem" onClick={() => { setMenu(null); router.back(); }}><span>Retour</span></button>
              <button role="menuitem" onClick={() => window.location.reload()}><span>Recharger</span></button>
            </>
          )}
        </div>
      )}

      {menu === "go" && (
        <div className="adat-menu" role="menu" style={{ left: left() }}>
          <AppLink onClick={() => setMenu(null)} role="menuitem" href="/dashboard"><span className="ck">{pathname === "/dashboard" ? "✓" : ""}</span><span>Bureau</span></AppLink>
          <hr />
          {apps.map((a) => (
            <AppLink onClick={() => setMenu(null)} key={a.id} role="menuitem" href={appPath(a)}>
              <span className="ck">{current?.id === a.id ? "✓" : ""}</span>
              <span>{a.t}</span>
            </AppLink>
          ))}
        </div>
      )}

      {menu === "user" && user && (
        <div className="adat-menu" role="menu" style={{ right: 8 }}>
          <div className="lab">{user.email}</div>
          <AppLink onClick={() => setMenu(null)} role="menuitem" href="/account"><span>Mon compte</span></AppLink>
          {isAdmin && <AppLink onClick={() => setMenu(null)} role="menuitem" href="/admin/utilisateurs"><span>Utilisateurs</span></AppLink>}
          <hr />
          <button role="menuitem" onClick={logout}><span>Se déconnecter</span></button>
        </div>
      )}
    </div>
  );
}
