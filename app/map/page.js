"use client";

import dynamic from "next/dynamic";
import Navbar from "@/components/Navbar";
import { Loading } from "@/components/adat/ui";

const ClientsMap = dynamic(() => import("@/components/ClientsMap"), {
  ssr: false,
  loading: () => (
    <div className="adat grid" style={{ height: "calc(100vh - var(--ax-top))" }}>
      <Loading>Chargement de la carte…</Loading>
    </div>
  ),
});

const MapPage = () => {
  return (
    <>
      <Navbar />
      <ClientsMap />
    </>
  );
};

export default MapPage;
