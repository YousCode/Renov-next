"use client";

import dynamic from 'next/dynamic';
import { AppShell, LoadingState } from '@/components/ui';

const ExplorerView = dynamic(() => import('../../components/ExplorerView'), {
  ssr: false,
  loading: () => <LoadingState />,
});

export default function ExplorerPage() {
  return (
    <AppShell>
      <ExplorerView />
    </AppShell>
  );
}
