import { unstable_cache } from 'next/cache';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@convex/_generated/api';

/* Public catalogue reads, cached on the server. Every visitor used to fetch
   the catalogue from Convex twice (once to render the page, once over a live
   connection in the browser), which used most of the Convex data allowance.
   Now Convex is asked at most once per REFRESH per page, the result is shared
   by all visitors and kept across deployments, and browsers get it inside
   the page. Admin edits show on the site within REFRESH seconds. */
const REFRESH = 600;
const opts = { revalidate: REFRESH, tags: ['catalog'] };

export const getCatalog = unstable_cache(
  async () => fetchQuery(api.catalog.getCatalog, {}),
  ['catalog-v2'],
  opts,
);

export const getProduct = unstable_cache(
  async (slug) => fetchQuery(api.catalog.getProduct, { slug }),
  ['product-v2'],
  opts,
);

export const getCategoryPage = unstable_cache(
  async (slug) => fetchQuery(api.catalog.getCategoryPage, { slug }),
  ['category-page-v2'],
  opts,
);
