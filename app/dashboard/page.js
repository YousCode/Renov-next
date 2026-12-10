"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import Navbar, { Icon } from "@/components/Navbar";
import { Page, PageHeader, Panel, Kpi, EtatChip } from "@/components/ui";
import {
  todayLocal, parseDay, mondayOf, addDays, iso, heure, euros, dayKey, byTime, countStates, fetchSales,
} from "@/lib/planning";

const SHORTCUTS = [
  { href: "/explorer", icon: "clients", title: "Chercher un client", sub: "Nom, téléphone, ville, n° de BC" },
  { href: "/statistics", icon: "stats", title: "Statistiques", sub: "Chiffre d'affaires et vendeurs" },
  { href: "/map", icon: "map", title: "Carte des clients", sub: "Tous les chantiers sur la carte" },
];

export default function Dashboard() {
  const user = useSelector((state) => state.Auth?.user ?? null);
  const today = todayLocal();
  const monday = useMemo(() => mondayOf(parseDay(today)), [today]);
  const [state, setState] = useState({ loaded: false, sales: [], error: null });

  useEffect(() => {
    let cancelled = false;
    fetchSales(iso(monday), iso(addDays(monday, 7)))
      .then((sales) => !cancelled && setState({ loaded: true, sales, error: null }))
      .catch((e) => !cancelled && setState({ loaded: true, sales: [], error: e.message }));
    return () => { cancelled = true; };
  }, [monday]);

  const todaySales = useMemo(
    () => state.sales.filter((s) => dayKey(s) === today).sort(byTime),
    [state.sales, today]
  );
  const week = useMemo(() => countStates(state.sales), [state.sales]);
  const loading = !state.loaded;

  const now = new Date();
  const hello = now.getHours() >= 18 ? "Bonsoir" : "Bonjour";
  const firstName = (user?.name || "").split(" ")[0];
  const dateLabel = now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <Navbar />
      <Page>
        <PageHeader
          eyebrow={<span suppressHydrationWarning>{dateLabel}</span>}
          title={
            <span suppressHydrationWarning>
              {hello}{firstName ? <>, <em>{firstName}</em></> : null}.
            </span>
          }
          sub={
            loading
              ? "Chargement de la journée…"
              : `${todaySales.length} rendez-vous aujourd'hui · ${week.total} cette semaine`
          }
        >
          <Link href={`/dates/${today}`} className="btn btn-primary">
            <Icon name="planning" className="w-[18px] h-[18px]" />
            Planning du jour
          </Link>
        </PageHeader>

        {state.error && <p className="mb-4 text-bad">{state.error}</p>}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
          <Kpi label="Aujourd'hui" value={todaySales.length} hint="rendez-vous" loading={loading} />
          <Kpi label="Vendus" value={week.DV} hint="DV cette semaine" loading={loading} />
          <Kpi label="En attente" value={week.attente} hint="à suivre cette semaine" loading={loading} />
          <Kpi label="Signé" value={euros(week.ca)} hint="TTC cette semaine" loading={loading} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4 [&>*]:min-w-0">
          <Panel
            title="Aujourd'hui"
            sub={loading ? "" : `${todaySales.length} rendez-vous`}
            action={<Link href={`/dates/${today}`} className="text-sm text-ink-3 hover:text-ink underline underline-offset-4 decoration-line">Ajouter / modifier</Link>}
          >
            {loading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-soft animate-pulse" />)}
              </div>
            ) : todaySales.length === 0 ? (
              <p className="text-ink-3 py-6 text-center">Aucun rendez-vous aujourd&apos;hui.</p>
            ) : (
              <ul className="divide-y divide-line-2">
                {todaySales.map((s) => (
                  <li key={s._id}>
                    <Link href={`/file/details/${s._id}`} className="flex items-center gap-4 py-3 px-1 rounded-lg hover:bg-soft transition-colors">
                      <span className="font-display text-[22px] w-[62px] shrink-0">{heure(s["DATE DE VENTE"])}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium truncate">
                          {[s["NOM DU CLIENT"], s["prenom"]].filter(Boolean).join(" ") || "—"}
                        </span>
                        <span className="block text-[12.5px] text-ink-3 truncate">
                          {[s["VILLE"], s["DESIGNATION"], s["VENDEUR"]].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <EtatChip etat={s["ETAT"]} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="flex flex-col gap-4">
            <Panel title="La semaine" sub={`du ${monday.getUTCDate()} au ${addDays(monday, 6).getUTCDate()}`}
              action={<Link href="/planning" className="text-sm text-ink-3 hover:text-ink underline underline-offset-4 decoration-line">Voir</Link>}>
              {[
                ["Rendez-vous", week.total],
                ["Vendus (DV)", week.DV],
                ["Non vendus (DNV)", week.DNV],
                ["ND", week.ND],
                ["En attente", week.attente],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2 border-t border-line-2 first:border-t-0 text-[13.5px]">
                  <span className="text-ink-2">{k}</span>
                  <b className="font-medium">{loading ? "…" : v}</b>
                </div>
              ))}
            </Panel>

            <div className="grid gap-2">
              {SHORTCUTS.map((s) => (
                <Link key={s.href} href={s.href} className="panel flex items-center gap-4 px-4 py-3.5 hover:border-accent transition-colors group">
                  <span className="w-10 h-10 rounded-xl border border-line-2 grid place-items-center text-accent">
                    <Icon name={s.icon} className="w-5 h-5" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium">{s.title}</span>
                    <span className="block text-[12.5px] text-ink-3">{s.sub}</span>
                  </span>
                  <span className="text-ink-3 group-hover:text-ink group-hover:translate-x-0.5 transition-transform">→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </Page>
    </>
  );
}
