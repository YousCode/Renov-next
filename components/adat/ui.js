"use client";

// Composants du kit ADAT. Tous les écrans intérieurs les utilisent : c'est ce qui garantit un rendu identique partout.
// Styles : components/adat/kit.css.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { goBack } from "./events";
import { Icon } from "./icons";
import { PRESET } from "./preset";

const cx = (...c) => c.filter(Boolean).join(" ");

// Page : fond commun, largeur, titre, sous-titre, bouton retour et actions à droite. width : "narrow" | "full" | undefined.
export function Page({ title, sub, back = false, actions, width, children }) {
  const router = useRouter();
  return (
    <main className="adat adat-page">
      <div className={cx("adat-in-w", width)}>
        {(title || actions || back) && (
          <header className="adat-head">
            {back && <Button icon="back" label="Retour" onClick={() => goBack(router)} />}
            <div>
              {title && <h1>{title}</h1>}
              {sub && <div className="sub">{sub}</div>}
            </div>
            {actions && <div className="acts">{actions}</div>}
          </header>
        )}
        {children}
      </div>
    </main>
  );
}

// Carte de verre. flush : sans marge intérieure (tableaux). over : passe au-dessus des suivantes (barre avec calendrier).
export function Card({ title, sub, action, flush, over, className, children, ...rest }) {
  return (
    <section className={cx("adat-card", flush && "flush", over && "over", className)} {...rest}>
      {(title || action) && (
        <div className="adat-ct">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <div className="sub">{sub}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Bouton. variant : "pri" (action principale, une seule par zone) | "dng" (suppression) | rien (neutre).
// Avec icon et label sans children : bouton rond, label sert d'infobulle et de nom accessible.
export function Button({ variant, size, icon, label, className, children, type = "button", ...rest }) {
  const only = icon && !children;
  return (
    <button type={type} className={cx("adat-b", variant, size, only && "ico", className)} aria-label={label} title={label} {...rest}>
      {icon && <Icon name={icon} width={1.9} />}
      {children}
    </button>
  );
}

// Choix exclusif : options = [[valeur, libellé], …]
export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="adat-seg" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

// Champ : libellé au-dessus, contrôle dessous. Le contrôle reçoit className="adat-inp". all : toute la largeur de .adat-form.
export function Field({ label, hint, all, children }) {
  return (
    <label className={cx("adat-f", all && "all")}>
      <span className="l">{label}</span>
      {children}
      {hint && <span className="h">{hint}</span>}
    </label>
  );
}

export function SearchInput({ className, style, ...props }) {
  return (
    <span className={cx("adat-search", className)} style={style}>
      <Icon name="search" width={2} />
      <input type="search" className="adat-inp" {...props} />
    </span>
  );
}

export function Kpi({ label, value, children }) {
  return (
    <section className="adat-card adat-kpi">
      <div className="k">{label}</div>
      <div className="v">{value}</div>
      <div className="d">{children}</div>
    </section>
  );
}

export const Chip = ({ tone, children }) => <span className={cx("adat-chip", tone)}>{children}</span>;

// Attente courte, sans forme connue : le logo dans son anneau
export const Loading = ({ children = "Chargement…" }) => (
  <div className="adat-load" role="status">
    <span className="mark"><img src={PRESET.logo} alt="" /></span>
    {children}
  </div>
);

// Attente d'un écran : sa silhouette, pour que rien ne saute à l'arrivée des données
const Sk = ({ w, h = 12, ...style }) => <span className="adat-sk" style={{ width: w, height: h, ...style }} />;

export const KpiSkeleton = () => (
  <div className="adat-grid" aria-hidden="true">
    {[96, 72, 110, 84].map((w) => (
      <section key={w} className="adat-card adat-kpi"><Sk w={w} /><Sk w={w + 54} h={28} marginTop={11} /><Sk w={w + 20} h={11} marginTop={15} /></section>
    ))}
  </div>
);

export const TableSkeleton = ({ rows = 8, cols = 7 }) => (
  <section className="adat-card flush" role="status" aria-label="Chargement">
    <div className="adat-bar"><Sk w={190} h={30} borderRadius={15} /><Sk w={240} h={30} borderRadius={15} marginLeft="auto" /></div>
    <div className="adat-skt" style={{ "--n": cols }}>
      {Array.from({ length: rows * cols }, (_, i) => <span key={i}><Sk w={`${45 + ((i * 37) % 50)}%`} animationDelay={`${Math.floor(i / cols) * 70}ms`} /></span>)}
    </div>
  </section>
);

export const FormSkeleton = ({ cards = 3, fields = 6 }) => (
  <div className="adat-stack" role="status" aria-label="Chargement">
    {Array.from({ length: cards }, (_, c) => (
      <section key={c} className="adat-card">
        <Sk w={120} h={14} marginBottom={18} />
        <div className="adat-form">{Array.from({ length: fields }, (_, i) => <div key={i}><Sk w={70} h={10} marginBottom={8} /><Sk w="100%" h={36} borderRadius={10} animationDelay={`${i * 60}ms`} /></div>)}</div>
      </section>
    ))}
  </div>
);

export const Empty = ({ title, children, action }) => (
  <div className="adat-empty"><b>{title}</b>{children}{action}</div>
);

export const ErrorNote = ({ children }) => <div className="adat-alert" role="alert">{children}</div>;

// Boîte de dialogue : Échap et clic à l'extérieur ferment. footer : boutons, l'action principale en dernier.
export function Dialog({ title, sub, onClose, footer, size, children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const before = document.activeElement;
    if (!box.current?.contains(before)) box.current?.focus();
    const onKey = (e) => e.key === "Escape" && close.current?.();
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); before?.focus?.(); };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="adat">
      <div className="adat-dim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
        <div ref={box} tabIndex={-1} className={cx("adat-dlg", size)} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} style={{ outline: "none" }}>
          <header>
            <div>
              <h2>{title}</h2>
              {sub && <div className="sub">{sub}</div>}
            </div>
            <Button size="sm" icon="close" label="Fermer" onClick={onClose} />
          </header>
          <div className="bd">{children}</div>
          {footer && <footer>{footer}</footer>}
        </div>
      </div>
    </div>,
    document.body
  );
}
