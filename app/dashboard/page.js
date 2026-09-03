"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter } from 'next/navigation';
import Navbar from "@/components/Navbar";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarAlt, faSearch, faChartBar, faArrowRight } from "@fortawesome/free-solid-svg-icons";

const Dashboard = () => {
  const user = useSelector((state) => state.Auth?.user ?? null);

  // On retire la référence à t("…"), en mettant directement les chaînes
  const [statusFilterCalendar, setStatusFilterCalendar] = useState("À faire");
  const [assignedToFilterCalendar, setAssignedToFilterCalendar] = useState({ name: '', value: '' });
  const [projectFilterCalendar, setProjectFilterCalendar] = useState({ name: "Tous projets", value: "all" });

  const router = useRouter();

  useEffect(() => {
    if (user) {
      setAssignedToFilterCalendar({ name: user.name, value: user._id });
    }
  }, [user]);

  const today = new Date().toISOString().split('T')[0];

  const sections = [
    {
      title: "Planning",
      subtitle: "Les rendez-vous du jour, ajout et mise à jour en direct",
      icon: faCalendarAlt,
      accent: "text-yellow-400",
      badge: "bg-yellow-100",
      onClick: () => router.push(`/dates/${today}`),
    },
    {
      title: "Recherche de Clients",
      subtitle: "Retrouver un client, son historique et ses ventes",
      icon: faSearch,
      accent: "text-blue-400",
      badge: "bg-blue-100",
      onClick: () => router.push('/explorer'),
    },
    {
      title: "Statistiques",
      subtitle: "Chiffre d'affaires, commissions et performance vendeurs",
      icon: faChartBar,
      accent: "text-green-400",
      badge: "bg-green-100",
      onClick: () => router.push('/statistics'),
    },
  ];

  return (
    <>
      <Navbar />
      <section
        className="flex flex-col items-center justify-center min-h-screen bg-cover bg-center"
        style={{ backgroundImage: "url('/explore-bg.jpg')" }}
      >
        <div className="z-10 p-4 w-full max-w-screen-md mx-auto space-y-6">
          <div className="text-center mb-2">
            <h1 className="text-3xl font-bold text-white drop-shadow-lg">
              {user?.name ? `Bonjour ${user.name} 👋` : "Bienvenue"}
            </h1>
            <p className="text-white/90 drop-shadow mt-1">
              {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>

          {sections.map((s) => (
            <div
              key={s.title}
              onClick={s.onClick}
              className="group bg-white bg-opacity-90 hover:bg-opacity-100 p-6 rounded-xl shadow-lg hover:shadow-xl transform transition-all duration-200 hover:scale-[1.02] cursor-pointer flex items-center gap-5"
            >
              <div className={`w-14 h-14 shrink-0 rounded-full ${s.badge} flex items-center justify-center`}>
                <FontAwesomeIcon icon={s.icon} className={`text-2xl ${s.accent}`} />
              </div>
              <div className="flex-1 text-left">
                <h2 className={`text-xl font-bold ${s.accent}`}>{s.title}</h2>
                <p className="text-sm text-gray-600 mt-0.5">{s.subtitle}</p>
              </div>
              <FontAwesomeIcon
                icon={faArrowRight}
                className="text-gray-300 group-hover:text-gray-500 group-hover:translate-x-1 transition-all"
              />
            </div>
          ))}
        </div>
      </section>
    </>
  );
};

export default Dashboard;
