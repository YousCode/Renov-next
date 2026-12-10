"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCalendarDays,
  faMagnifyingGlass,
  faChartPie,
  faTableList,
  faMapLocationDot,
  faChevronRight,
} from "@fortawesome/free-solid-svg-icons";
import { AppShell, Page, todayKey } from "@/components/ui";

const SHORTCUTS = [
  {
    title: "Rechercher un client",
    text: "Par nom, téléphone, adresse, ville ou désignation",
    icon: faMagnifyingGlass,
    href: "/explorer",
  },
  {
    title: "Toutes les ventes",
    text: "Le tableau complet, filtrable par mois et par année",
    icon: faTableList,
    href: "/all-sales",
  },
  {
    title: "Statistiques",
    text: "Chiffre d'affaires, commissions et classement vendeurs",
    icon: faChartPie,
    href: "/statistics",
  },
  {
    title: "Carte des clients",
    text: "Les chantiers et rendez-vous placés sur la carte",
    icon: faMapLocationDot,
    href: "/map",
  },
];

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const noopSubscribe = () => () => {};

const Dashboard = () => {
  const user = useSelector((state) => state.Auth?.user ?? null);
  const router = useRouter();

  // Date affichée calculée côté navigateur uniquement (fuseau de l'utilisateur)
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const now = isClient ? new Date() : null;
  const [picked, setPickDate] = useState("");
  const pickDate = picked || (isClient ? todayKey() : "");

  const firstName = user?.name ? user.name.split(" ")[0] : null;
  const weekday = now ? capitalize(now.toLocaleDateString("fr-FR", { weekday: "long" })) : " ";
  const dayMonth = now ? now.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : " ";

  const openDay = (e) => {
    e.preventDefault();
    router.push(`/dates/${pickDate || todayKey()}`);
  };

  return (
    <AppShell>
      <Page>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
          {/* Héros : la journée */}
          <section className="relative min-w-0 overflow-hidden rounded-3xl bg-rh-forest text-white min-h-[340px] flex">
            <img
              src="/explore-bg.jpg"
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-35 mix-blend-luminosity"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-rh-forest via-rh-forest/85 to-rh-forest/40" />
            <div className="relative flex flex-col justify-between w-full min-w-0 p-6 sm:p-10">
              <p className="text-[15px] text-white/75">
                {firstName ? `Bonjour ${firstName}` : "Bonjour"}
              </p>

              <div className="mt-10">
                <h1 className="font-display leading-[0.95] text-[clamp(3rem,2rem+4vw,5.25rem)]">
                  <span className="block text-rh-leaf">{weekday}</span>
                  <span className="block">{dayMonth}</span>
                </h1>
              </div>

              <form onSubmit={openDay} className="mt-8 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push(`/dates/${todayKey()}`)}
                  className="rh-btn h-11 px-5 w-full sm:w-auto bg-rh-lemon text-rh-forest hover:bg-[#f6e07a] font-semibold"
                >
                  <FontAwesomeIcon icon={faCalendarDays} className="w-4 h-4" />
                  Planning du jour
                </button>
                <div className="flex items-center h-11 w-full sm:w-auto rounded-lg bg-white/10 ring-1 ring-white/15 focus-within:ring-white/40 transition">
                  <label htmlFor="pick-day" className="sr-only">Ouvrir le planning d&apos;un autre jour</label>
                  <input
                    id="pick-day"
                    type="date"
                    value={pickDate}
                    onChange={(e) => setPickDate(e.target.value)}
                    className="h-full flex-1 min-w-0 bg-transparent px-3 text-sm text-white [color-scheme:dark] focus:outline-none"
                  />
                  <button type="submit" className="h-full px-4 text-sm font-medium border-l border-white/15 hover:bg-white/10 rounded-r-lg rh-focus">
                    Ouvrir
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* Raccourcis */}
          <section aria-labelledby="shortcuts" className="rh-card p-2 min-w-0 flex flex-col">
            <h2 id="shortcuts" className="sr-only">Raccourcis</h2>
            <ul className="divide-y divide-rh-line/70 flex-1 grid grid-cols-1 grid-rows-4">
              {SHORTCUTS.map((s) => (
                <li key={s.href} className="min-w-0">
                  <Link
                    href={s.href}
                    className="group h-full flex items-center gap-4 px-4 py-4 rounded-xl hover:bg-rh-canvas transition-colors rh-focus"
                  >
                    <span className="w-11 h-11 shrink-0 rounded-xl bg-rh-leaf-soft text-rh-forest grid place-items-center">
                      <FontAwesomeIcon icon={s.icon} className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-semibold text-rh-ink">{s.title}</span>
                      <span className="block text-[13px] text-rh-muted mt-0.5 truncate">{s.text}</span>
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronRight}
                      className="w-3 h-3 text-rh-muted/50 group-hover:text-rh-forest group-hover:translate-x-0.5 transition"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </Page>
    </AppShell>
  );
};

export default Dashboard;
