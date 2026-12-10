"use client";

// Petits éléments communs du design (même langage que les autres CRM)
import { ETATS, etatKey } from "@/lib/planning";

/** En-tête de page : sur-titre, grand titre, sous-titre, actions à droite */
export function PageHeader({ eyebrow, title, sub, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="h-display text-[32px] md:text-[40px]">{title}</h1>
        {sub && <p className="mt-2 text-ink-3 text-[14.5px]">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** Contenu d'une page, avec les marges du thème */
export function Page({ children, className = "" }) {
  return <main className={`px-4 md:px-8 pt-6 md:pt-8 pb-14 max-w-[1500px] ${className}`}>{children}</main>;
}

/** Panneau avec titre */
export function Panel({ title, sub, action, children, className = "" }) {
  return (
    <section className={`panel p-5 min-w-0 ${className}`}>
      {(title || action) && (
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <div>
            {title && <h2 className="font-display text-[22px] leading-tight">{title}</h2>}
            {sub && <div className="text-xs text-ink-3 tracking-wide mt-0.5">{sub}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Pastille d'état du planning (DV, DNV, ND, En attente) */
export function EtatChip({ etat, className = "" }) {
  const key = etatKey(etat);
  if (!key) return null;
  const e = ETATS[key] || { label: etat, color: "var(--fg-3)" };
  return (
    <span className={`chip ${className}`} style={{ color: e.color, borderColor: "currentColor" }}>
      <i className="w-1.5 h-1.5 rounded-full" style={{ background: "currentColor" }} />
      <span>{e.label}</span>
    </span>
  );
}

/** Chiffre clé */
export function Kpi({ label, value, hint, loading }) {
  return (
    <div className="panel px-5 pt-4 pb-4">
      <div className="eyebrow">{label}</div>
      <div className="font-display text-[30px] md:text-[34px] leading-tight mt-2">{loading ? "…" : value}</div>
      {hint && <div className="text-[12.5px] text-ink-3 mt-1">{hint}</div>}
    </div>
  );
}
