import { unstable_cache } from 'next/cache';

/* Public catalogue reads cached on the Vercel server for 24h and invalidated
   on demand via revalidateTag('catalog') whenever Admin edits products,
   categories, groups, or specs. This keeps 5,000+ visitors/day near zero DB calls. */
const REFRESH = 86400;
const opts = { revalidate: REFRESH, tags: ['catalog'] };

async function fetchPublic(path) {
  const base = (process.env.CF_API_URL || '').replace(/\/$/, '');
  if (!base) throw new Error('CF_API_URL is not configured');
  const headers = process.env.CF_API_SECRET ? { 'x-api-secret': process.env.CF_API_SECRET } : undefined;
  const res = await fetch(`${base}${path}`, { cache: 'no-store', headers });
  if (!res.ok) throw new Error(`Catalog API ${res.status} on ${path}`);
  return res.json();
}

export const getCatalog = unstable_cache(
  async () => fetchPublic('/public/catalog'),
  ['catalog-v3'],
  opts,
);

export const getProduct = unstable_cache(
  async (slug) => fetchPublic(`/public/product/${encodeURIComponent(slug)}`),
  ['product-v3'],
  opts,
);

export const getCategoryPage = unstable_cache(
  async (slug) => fetchPublic(`/public/category/${encodeURIComponent(slug)}`),
  ['category-page-v3'],
  opts,
);
