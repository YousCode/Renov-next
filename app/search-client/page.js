// app/search-client/page.js

import { Suspense } from 'react';
import Navbar from '@/components/Navbar';
import { Loading, Page } from '@/components/adat/ui';
import SearchClient from '../../components/SearchClient';

const SearchClientPage = () => {
  return (
    <>
      <Navbar />
      {/* SearchClient lit l'URL (useSearchParams) : Suspense requis pour le prerender */}
      <Suspense fallback={<Page title="Fiches clients" back><Loading /></Page>}>
        <SearchClient />
      </Suspense>
    </>
  )
};

export default SearchClientPage;
