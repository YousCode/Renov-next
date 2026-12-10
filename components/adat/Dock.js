"use client";

// Dock ADAT. Toujours visible sur le bureau ; dans les applis il se range sous le bord de l'écran
// et revient quand la souris touche le bas : il ne recouvre jamais les tableaux.
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { AppIcon } from "./icons";
import { appForPath, appPath, visibleApps } from "./preset";

export default function Dock() {
  const pathname = usePathname() || "";
  const isAdmin = useSelector((s) => s.Auth?.user?.role === "admin");
  const [show, setShow] = useState(false);
  const onDesk = pathname === "/dashboard";
  const current = appForPath(pathname);
  const apps = visibleApps(isAdmin);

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
            <Link
              href={appPath(a)}
              title={a.t}
              aria-label={a.t}
              aria-current={current?.id === a.id ? "page" : undefined}
              className={current?.id === a.id ? "open" : ""}
              onClick={() => setShow(false)}
            >
              <AppIcon app={a} />
            </Link>
          </span>
        ))}
      </nav>
    </div>
  );
}
