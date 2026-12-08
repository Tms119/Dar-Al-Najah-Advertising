'use client';

import { createContext, useContext } from 'react';
/* Holds the catalogue (categories + product cards). It is loaded on the
   server from a shared cache (src/lib/catalogCache.js) and sent with the
   page, so browsers don't open their own Convex connection for it. */
const CatalogContext = createContext({ categories: [], products: [], types: [] });

export function CatalogProvider({ catalog, children }) {
  return <CatalogContext.Provider value={catalog}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => useContext(CatalogContext);
