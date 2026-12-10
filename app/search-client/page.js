// app/search-client/page.js

import { Suspense } from 'react';
import SearchClient from '../../components/SearchClient';
import { AppShell, LoadingState } from '@/components/ui';

const SearchClientPage = () => {
  return (
    <AppShell>
      {/* SearchClient lit l'URL (useSearchParams) : Suspense requis pour le prerender */}
      <Suspense fallback={<LoadingState />}>
        <SearchClient />
      </Suspense>
    </AppShell>
  );
};

export default SearchClientPage;
