"use client";

import { Navbar } from '@/components/Navbar';
import { Loading, Page } from '@/components/adat/ui';
import dynamic from 'next/dynamic';

const ExplorerView = dynamic(() => import('../../components/ExplorerView'), {
  ssr: false,
  loading: () => <Page width="narrow" title="Chercher un client"><Loading /></Page>,
});

export default function ExplorerPage() {
  return (
    <>
      <Navbar />
      <ExplorerView />
    </>
  );
}
