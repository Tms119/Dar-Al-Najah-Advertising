import { Suspense } from 'react';
import { getCatalog } from '@/lib/catalogCache';
import { CatalogProvider } from '@/components/CatalogProvider';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import RevealObserver from '@/components/RevealObserver';
import WhatsAppFab from '@/components/WhatsAppFab';
import PerfObserver from '@/components/PerfObserver';
import NavigationPreloader from '@/components/NavigationPreloader';
import { JsonLd, businessSchema } from '@/lib/structuredData';

export default async function SiteLayout({ children }) {
  const catalog = await getCatalog();
  return (
    <CatalogProvider catalog={catalog}>
      {/* who the business is and what it offers, for search and AI answer engines */}
      <JsonLd data={businessSchema(catalog?.categories ?? [])} />
      <Header />
      <Suspense fallback={null}><NavigationPreloader /></Suspense>
      <main>{children}</main>
      <Footer />
      <WhatsAppFab />
      <RevealObserver />
      <PerfObserver />
    </CatalogProvider>
  );
}
