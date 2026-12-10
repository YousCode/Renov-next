"use client";

import Navbar from "@/components/Navbar";

/** Coque commune des écrans refondus : menu + fond + typographie. */
export function AppShell({ children, className = "", mainClassName = "" }) {
  return (
    <div className={`rh-app min-h-screen flex flex-col ${className}`}>
      <Navbar />
      <main className={`flex-1 ${mainClassName}`}>{children}</main>
    </div>
  );
}

/** Conteneur de page : largeur et marges cohérentes partout. */
export function Page({ children, size = "default", className = "" }) {
  const width = { narrow: "max-w-3xl", default: "max-w-6xl", wide: "max-w-7xl" }[size];
  return <div className={`${width} mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 ${className}`}>{children}</div>;
}

/** En-tête de page : titre serif, sous-titre, actions alignées à droite. */
export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-8">
      <div className="min-w-0">
        {back}
        <h1 className="rh-title">{title}</h1>
        {subtitle && <p className="rh-sub mt-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

export function Spinner({ className = "w-5 h-5" }) {
  return (
    <span
      role="status"
      aria-label="Chargement"
      className={`inline-block ${className} rounded-full border-2 border-rh-sage/25 border-t-rh-sage animate-spin`}
    />
  );
}

/** État de chargement plein écran, dans la coque. */
export function LoadingState({ label = "Chargement…" }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-32 text-rh-muted text-sm">
      <Spinner className="w-7 h-7" />
      {label}
    </div>
  );
}

/** Message d'erreur ou d'état vide, avec action facultative. */
export function Notice({ tone = "neutral", title, children, action }) {
  const tones = {
    neutral: "bg-white border-rh-line text-rh-ink",
    danger: "bg-[#fdf2f2] border-[#f3c9c9] text-[#8f2424]",
  };
  return (
    <div className={`rounded-2xl border px-5 py-4 ${tones[tone]}`}>
      {title && <p className="font-semibold text-sm">{title}</p>}
      {children && <div className="text-sm mt-0.5 opacity-80">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function initials(name = "", email = "") {
  const src = (name || email.split("@")[0] || "").trim();
  if (!src) return "RH";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || src.slice(0, 2).toUpperCase();
}

/** yyyy-mm-dd en date locale (et non UTC, qui décale après 23h). */
export function todayKey() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
