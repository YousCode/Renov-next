"use client";

// Dock ADAT. Toujours visible sur le bureau ; dans les applis il se range sous le bord de l'écran
// et revient quand la souris touche le bas : il ne recouvre jamais les tableaux.
import { useState } from "react";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { canManageAccounts } from "@/utils/titulaires";
import { AppIcon } from "./icons";
import { appForPath, appPath, visibleApps } from "./preset";
import { AppLink, focusWin, useWins } from "./wins";

export default function Dock() {
  const pathname = usePathname() || "";
  const isAdmin = useSelector((s) => canManageAccounts(s.Auth?.user));
  const [show, setShow] = useState(false);
  const onDesk = pathname === "/dashboard";
  const current = appForPath(pathname);
  const apps = visibleApps(isAdmin);
  const wins = useWins();
  const winsOf = (a) => (onDesk ? wins.filter((w) => appForPath(w.path)?.id === a.id) : []);
  // Une fenêtre réduite de l'appli revient d'abord ; sinon l'appli s'ouvre.
  const onApp = (a) => (e) => {
    setShow(false);
    const min = winsOf(a).filter((w) => w.min).pop();
    if (min && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); focusWin(min.id); }
  };

  return (
    <div className="adat">
      {!onDesk && <div className="adat-dock-edge" onPointerEnter={() => setShow(true)} aria-hidden="true" />}
      <nav
        className={`adat-dock${onDesk ? "" : " auto"}${show ? " show" : ""}`}
        aria-label="Dock"
        onPointerLeave={() => setShow(false)}
      >
        {apps.map((a, i) => (
          <span key={a.id} style={{ display: "contents" }}>
            {i === 1 && <span className="sep" aria-hidden="true" />}
            <AppLink
              href={appPath(a)}
              title={a.t}
              aria-label={a.t}
              aria-current={current?.id === a.id ? "page" : undefined}
              className={current?.id === a.id || winsOf(a).length ? "open" : ""}
              onClick={onApp(a)}
            >
              <AppIcon app={a} />
            </AppLink>
          </span>
        ))}
      </nav>
    </div>
  );
}
