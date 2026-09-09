// app/search-client/page.js

import { Suspense } from 'react';
import Navbar from '@/components/Navbar';
import SearchClient from '../../components/SearchClient';

const SearchClientPage = () => {
  return (
    <>
      <Navbar />
      {/* SearchClient lit l'URL (useSearchParams) : Suspense requis pour le prerender */}
      <Suspense fallback={null}>
        <SearchClient />
      </Suspense>
    </>
  )
};

export default SearchClientPage;
