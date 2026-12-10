"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";

// Les rendez-vous sont enregistrés en « heure murale » UTC (le planning du jour
// affiche l'heure avec timeZone UTC) : on calcule tout en UTC pour rester aligné.

const JOURS = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

const ETATS = {
  DV: { label: "DV", cls: "bg-green-600 text-white" },
  DNV: { label: "DNV", cls: "bg-red-500 text-white" },
  ND: { label: "ND", cls: "bg-gray-500 text-white" },
  "EN ATTENTE": { label: "En attente", cls: "bg-amber-300 text-black" },
};

function todayLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDay(str) {
  const d = new Date(`${str}T00:00:00.000Z`);
  return isNaN(d.getTime()) ? null : d;
}

function iso(d) {
  return d.toISOString().split("T")[0];
}

function addDays(d, n) {
  const r = new Date(d);
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

// Lundi de la semaine qui contient d
function mondayOf(d) {
  const shift = (d.getUTCDay() + 6) % 7;
  return addDays(d, -shift);
}

function weekNumber(d) {
  // Numéro de semaine ISO
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const firstThursday = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - firstThursday) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

const heure = (v) =>
  new Date(v).toLocaleTimeString("fr-FR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });

const euros = (n) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n || 0);

const etatKey = (v) => String(v || "").trim().toUpperCase();

function EtatBadge({ etat }) {
  const key = etatKey(etat);
  if (!key) return null;
  const e = ETATS[key] || { label: etat, cls: "bg-white text-black border border-black" };
  return <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${e.cls}`}>{e.label}</span>;
}

function RdvCard({ sale }) {
  const nom = [sale["NOM DU CLIENT"], sale["prenom"]].filter(Boolean).join(" ");
  return (
    <Link
      href={`/file/details/${sale._id}`}
      className="block border border-black/70 rounded-md bg-white/70 hover:bg-white px-2 py-1.5 transition-colors"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-bold text-sm">{heure(sale["DATE DE VENTE"])}</span>
        <EtatBadge etat={sale["ETAT"]} />
      </div>
      <div className="font-semibold text-sm leading-tight truncate" title={nom}>{nom || "—"}</div>
      {sale["VILLE"] && <div className="text-xs text-gray-700 truncate">{sale["VILLE"]}</div>}
      {sale["DESIGNATION"] && (
        <div className="text-xs text-gray-600 truncate" title={sale["DESIGNATION"]}>{sale["DESIGNATION"]}</div>
      )}
      {sale["VENDEUR"] && <div className="text-[11px] text-gray-500 truncate">👤 {sale["VENDEUR"]}</div>}
    </Link>
  );
}

function WeekPlanning() {
  const router = useRouter();
  const params = useSearchParams();
  const today = todayLocal();

  const monday = useMemo(() => {
    const ref = parseDay(params.get("semaine") || "") || parseDay(today);
    return mondayOf(ref);
  }, [params, today]);
  const mondayStr = iso(monday);

  const [state, setState] = useState({ key: null, sales: [], error: null });

  useEffect(() => {
    let cancelled = false;
    const from = mondayStr;
    const to = iso(addDays(monday, 7));
    fetch(`/api/ventes?from=${from}&to=${to}`, { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Session expirée, reconnectez-vous." : "Chargement impossible.");
        return r.json();
      })
      .then((d) => !cancelled && setState({ key: mondayStr, sales: d.data || [], error: null }))
      .catch((e) => !cancelled && setState({ key: mondayStr, sales: [], error: e.message }));
    return () => { cancelled = true; };
  }, [monday, mondayStr]);

  const loading = state.key !== mondayStr;

  // Rendez-vous groupés par jour et triés par heure
  const byDay = useMemo(() => {
    const map = {};
    for (const s of state.sales) {
      const d = s["DATE DE VENTE"] ? iso(new Date(s["DATE DE VENTE"])) : null;
      if (!d) continue;
      (map[d] ||= []).push(s);
    }
    for (const k of Object.keys(map)) {
      map[k].sort((a, b) => new Date(a["DATE DE VENTE"]) - new Date(b["DATE DE VENTE"]));
    }
    return map;
  }, [state.sales]);

  // Lundi → samedi, et le dimanche seulement s'il y a des rendez-vous
  const days = useMemo(() => {
    const list = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    return list.filter((d, i) => i < 6 || (byDay[iso(d)] || []).length > 0);
  }, [monday, byDay]);

  const stats = useMemo(() => {
    const s = { total: state.sales.length, DV: 0, DNV: 0, ND: 0, attente: 0, ca: 0 };
    for (const v of state.sales) {
      const k = etatKey(v["ETAT"]);
      if (k === "DV") {
        s.DV++;
        s.ca += Number(v["MONTANT TTC"]) || 0;
      } else if (k === "DNV") s.DNV++;
      else if (k === "ND") s.ND++;
      else s.attente++;
    }
    return s;
  }, [state.sales]);

  const sunday = addDays(monday, 6);
  const title = `Semaine ${weekNumber(monday)} · du ${monday.getUTCDate()} ${MOIS[monday.getUTCMonth()]} au ${sunday.getUTCDate()} ${MOIS[sunday.getUTCMonth()]} ${sunday.getUTCFullYear()}`;
  const go = (d) => router.push(`/planning?semaine=${iso(d)}`);
  const isCurrentWeek = mondayStr === iso(mondayOf(parseDay(today)));

  return (
    <div className="p-4 md:p-6 font-garamond">
      {/* En-tête : navigation de semaine */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-2xl text-black font-bold">{title}</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => go(addDays(monday, -7))}
            title="Semaine précédente"
            className="px-3 py-1 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-lg leading-none"
          >
            ‹
          </button>
          <button
            onClick={() => router.push("/planning")}
            disabled={isCurrentWeek}
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-800 disabled:opacity-40 text-white rounded-lg text-sm"
          >
            Cette semaine
          </button>
          <input
            type="date"
            value={mondayStr}
            onChange={(e) => e.target.value && go(parseDay(e.target.value))}
            className="border border-gray-400 p-1 rounded-md text-sm bg-white/70 cursor-pointer"
            title="Aller à une date"
          />
          <button
            onClick={() => go(addDays(monday, 7))}
            title="Semaine suivante"
            className="px-3 py-1 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-lg leading-none"
          >
            ›
          </button>
        </div>
      </div>

      {/* Résumé de la semaine */}
      <div className="flex flex-wrap gap-2 mb-4 text-sm">
        {[
          [`${stats.total} RDV`, "bg-white"],
          [`${stats.DV} DV`, "bg-green-100"],
          [`${stats.DNV} DNV`, "bg-red-100"],
          [`${stats.ND} ND`, "bg-gray-100"],
          [`${stats.attente} en attente`, "bg-amber-100"],
          [`Signé : ${euros(stats.ca)} TTC`, "bg-white font-bold"],
        ].map(([txt, cls]) => (
          <span key={txt} className={`border border-black/60 rounded-full px-3 py-1 ${cls}`}>
            {loading ? "…" : txt}
          </span>
        ))}
      </div>

      {state.error && <p className="mb-4 text-red-700 font-semibold">{state.error}</p>}

      {/* Grille : une colonne par jour (empilées sur mobile) */}
      <div
        className="grid gap-2 grid-cols-1 md:[grid-template-columns:var(--cols)]"
        style={{ "--cols": `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d) => {
          const key = iso(d);
          const list = byDay[key] || [];
          const isToday = key === today;
          return (
            <section
              key={key}
              className={`border border-black rounded-lg flex flex-col min-h-[140px] md:min-h-[420px] ${
                isToday ? "ring-2 ring-green-700" : ""
              }`}
              style={{ backgroundColor: "#FFFACD" }}
            >
              <Link
                href={`/dates/${key}`}
                className={`flex items-baseline justify-between px-2 py-1.5 border-b border-black rounded-t-lg hover:bg-[#fdf6b8] ${
                  isToday ? "bg-green-700 text-white hover:bg-green-800" : ""
                }`}
                title="Ouvrir le planning du jour"
              >
                <span className="font-bold">
                  {JOURS[d.getUTCDay()]} {String(d.getUTCDate()).padStart(2, "0")}/{String(d.getUTCMonth() + 1).padStart(2, "0")}
                </span>
                <span className="text-xs">{loading ? "" : `${list.length} RDV`}</span>
              </Link>

              <div className="flex-1 p-1.5 space-y-1.5">
                {loading ? (
                  Array.from({ length: 2 }).map((_, i) => (
                    <div key={i} className="h-16 rounded-md animate-pulse" style={{ backgroundColor: "#e8e0a0" }} />
                  ))
                ) : (
                  list.map((s) => <RdvCard key={s._id} sale={s} />)
                )}
              </div>

              <Link
                href={`/dates/${key}`}
                className="text-center text-xs py-1.5 border-t border-black/30 hover:bg-[#fdf6b8] rounded-b-lg"
              >
                + Ajouter / modifier
              </Link>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function PlanningPage() {
  return (
    <>
      <Navbar />
      <Suspense fallback={null}>
        <WeekPlanning />
      </Suspense>
    </>
  );
}
