"use client";

import dynamic from "next/dynamic";
import { AppShell, LoadingState } from "@/components/ui";

const ClientsMap = dynamic(() => import("@/components/ClientsMap"), {
  ssr: false,
  loading: () => <LoadingState label="Chargement de la carte…" />,
});

const MapPage = () => {
  return (
    <AppShell>
      <ClientsMap />
    </AppShell>
  );
};

export default MapPage;
