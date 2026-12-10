"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { Page, PageHeader, EtatChip } from "@/components/ui";
import {
  JOURS, MOIS, todayLocal, parseDay, iso, addDays, mondayOf, weekNumber, heure, euros,
  dayKey, byTime, countStates, fetchSales,
} from "@/lib/planning";

function RdvCard({ sale }) {
  const nom = [sale["NOM DU CLIENT"], sale["prenom"]].filter(Boolean).join(" ");
  return (
    <Link
      href={`/file/details/${sale._id}`}
      className="block rounded-xl border border-line-2 bg-glass hover:border-accent px-3 py-2.5 transition-colors"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[19px] leading-none">{heure(sale["DATE DE VENTE"])}</span>
        <EtatChip etat={sale["ETAT"]} className="!h-5 !px-2 !text-[11px]" />
      </div>
      <div className="mt-1.5 font-medium text-[13.5px] leading-tight truncate" title={nom}>{nom || "—"}</div>
      {sale["VILLE"] && <div className="text-[12px] text-ink-3 truncate">{sale["VILLE"]}</div>}
      {sale["DESIGNATION"] && (
        <div className="text-[12px] text-ink-3 truncate" title={sale["DESIGNATION"]}>{sale["DESIGNATION"]}</div>
      )}
      {sale["VENDEUR"] && (
        <div className="mt-1 text-[10.5px] uppercase tracking-[0.12em] text-ink-3 truncate">{sale["VENDEUR"]}</div>
      )}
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
    fetchSales(mondayStr, iso(addDays(monday, 7)))
      .then((sales) => !cancelled && setState({ key: mondayStr, sales, error: null }))
      .catch((e) => !cancelled && setState({ key: mondayStr, sales: [], error: e.message }));
    return () => { cancelled = true; };
  }, [monday, mondayStr]);

  const loading = state.key !== mondayStr;

  // Rendez-vous groupés par jour et triés par heure
  const byDay = useMemo(() => {
    const map = {};
    for (const s of state.sales) {
      const d = dayKey(s);
      if (d) (map[d] ||= []).push(s);
    }
    for (const k of Object.keys(map)) map[k].sort(byTime);
    return map;
  }, [state.sales]);

  // Lundi → samedi, et le dimanche seulement s'il y a des rendez-vous
  const days = useMemo(() => {
    const list = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    return list.filter((d, i) => i < 6 || (byDay[iso(d)] || []).length > 0);
  }, [monday, byDay]);

  const stats = useMemo(() => countStates(state.sales), [state.sales]);

  const sunday = addDays(monday, 6);
  const go = (d) => router.push(`/planning?semaine=${iso(d)}`);
  const isCurrentWeek = mondayStr === iso(mondayOf(parseDay(today)));

  return (
    <Page>
      <PageHeader
        eyebrow={`Semaine ${weekNumber(monday)} · ${sunday.getUTCFullYear()}`}
        title={
          <>
            Du {monday.getUTCDate()} <em>au {sunday.getUTCDate()} {MOIS[sunday.getUTCMonth()]}</em>
          </>
        }
        sub={
          loading
            ? "Chargement…"
            : `${stats.total} RDV · ${stats.DV} DV · ${stats.DNV} DNV · ${stats.ND} ND · ${stats.attente} en attente · ${euros(stats.ca)} signés TTC`
        }
      >
        <button onClick={() => go(addDays(monday, -7))} title="Semaine précédente" className="btn !px-3 text-lg">‹</button>
        <button onClick={() => router.push("/planning")} disabled={isCurrentWeek} className="btn">Cette semaine</button>
        <input
          type="date"
          value={mondayStr}
          onChange={(e) => e.target.value && go(parseDay(e.target.value))}
          className="field !w-auto !min-h-[40px] cursor-pointer"
          title="Aller à une date"
        />
        <button onClick={() => go(addDays(monday, 7))} title="Semaine suivante" className="btn !px-3 text-lg">›</button>
      </PageHeader>

      {state.error && <p className="mb-4 text-bad">{state.error}</p>}

      {/* Une colonne par jour (empilées sur téléphone) */}
      <div
        className="grid gap-3 grid-cols-1 md:[grid-template-columns:var(--cols)]"
        style={{ "--cols": `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d) => {
          const key = iso(d);
          const list = byDay[key] || [];
          const isToday = key === today;
          return (
            <section
              key={key}
              className={`rounded-xl border flex flex-col min-h-[120px] md:min-h-[440px] bg-paper-2 ${
                isToday ? "border-accent" : "border-line-2"
              }`}
            >
              <Link
                href={`/dates/${key}`}
                className="flex items-baseline justify-between gap-2 px-3 pt-3 pb-2 group"
                title="Ouvrir le planning du jour"
              >
                <span>
                  <span className={`block text-[11px] uppercase tracking-[0.16em] ${isToday ? "text-accent" : "text-ink-3"}`}>
                    {isToday ? "Aujourd'hui" : JOURS[d.getUTCDay()]}
                  </span>
                  <span className="font-display text-[26px] leading-none group-hover:text-accent transition-colors">
                    {d.getUTCDate()}
                    <span className="text-[14px] text-ink-3 ml-1">{MOIS[d.getUTCMonth()]}</span>
                  </span>
                </span>
                <span className="text-[12px] text-ink-3">{loading ? "" : list.length ? `${list.length} RDV` : ""}</span>
              </Link>

              <div className="flex-1 px-2 pb-2 space-y-2">
                {loading
                  ? [0, 1].map((i) => <div key={i} className="h-20 rounded-xl bg-soft animate-pulse" />)
                  : list.map((s) => <RdvCard key={s._id} sale={s} />)}
              </div>

              <Link
                href={`/dates/${key}`}
                className="mx-2 mb-2 text-center text-[12px] tracking-wide py-2 rounded-lg border border-dashed border-line text-ink-3 hover:text-ink hover:border-ink-3 transition-colors"
              >
                + Ajouter / modifier
              </Link>
            </section>
          );
        })}
      </div>
    </Page>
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
