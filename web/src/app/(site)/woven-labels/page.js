import { notFound } from 'next/navigation';
import { getCategoryPage } from '@/lib/catalogCache';
import WovenLabelsView from './WovenLabelsView';
import { JsonLd, breadcrumbSchema, serviceSchema } from '@/lib/structuredData';

export const metadata = {
  title: 'Woven Labels in Dubai',
  alternates: { canonical: '/woven-labels' },
  description: 'Custom woven labels in Dubai: damask, satin, polyester and cotton. Center fold, end fold, straight cut and soft edge labels for garments, t shirts, caps, bags and uniforms. Bulk, wholesale, private label and OEM.',
};

export default async function WovenLabelsPage() {
  const page = await getCategoryPage('woven-labels');
  if (!page) notFound();
  return (
    <>
      <JsonLd data={[
        serviceSchema({
          name: 'Custom woven labels',
          description: metadata.description,
          path: '/woven-labels',
          category: 'Woven labels',
        }),
        breadcrumbSchema([['Home', '/'], ['Woven Labels', '/woven-labels']]),
      ]} />
      <WovenLabelsView page={page} />
    </>
  );
}
