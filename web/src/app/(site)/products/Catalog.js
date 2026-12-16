'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { categoryHref, waLink } from '@/data/site';
import { findSimilarItems, hydrateSearchItems, searchItems } from '@/lib/productSearch';
import { WhatsAppIcon } from '@/components/icons';
import ProductCard from '@/components/ProductCard';
import { useCatalog } from '@/components/CatalogProvider';
import { useTabsRow } from '@/lib/useTabsRow';
import { hideNavPreloader } from '@/components/NavigationPreloader';

export default function Catalog({ initialCat = 'all', initialQ = '' }) {
  const { categories: CATALOG, products: PRODUCTS, types = [] } = useCatalog();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const [cat, setCatState] = useState(initialCat);
  const [group, setGroup] = useState('all');
  const [q, setQ] = useState(initialQ || urlQ);
  const [sort, setSort] = useState('featured');
  const tabsRef = useTabsRow();
  const lastUrlQ = useRef(urlQ);

  useLayoutEffect(() => {
    hideNavPreloader();
  }, [cat]);

  useEffect(() => {
    if (urlQ !== lastUrlQ.current) {
      lastUrlQ.current = urlQ;
      setQ(urlQ);
    }
  }, [urlQ]);

  const hydrated = useMemo(() => hydrateSearchItems(PRODUCTS, types), [PRODUCTS, types]);
  const ALL = useMemo(() => {
    const wovenIds = new Set(PRODUCTS.filter((p) => p.in?.some((x) => x.c === 'woven-labels')).map((p) => p.id));
    const wovenCard = {
      id: 'woven-labels-category',
      name: 'Woven Labels',
      group: 'Category',
      href: '/woven-labels',
      image: PRODUCTS.find((p) => p.id === 'custom-woven-labels')?.image ?? null,
      shape: 'tag',
      color: '#0E9F8E',
      tint: '#DDF5F1',
      category: 'woven-labels',
      categoryName: 'Woven Labels',
      in: [{ c: 'woven-labels', g: 'Category' }],
      featured: false,
    };
    return [wovenCard, ...hydrated.filter((p) => !wovenIds.has(p.id))];
  }, [PRODUCTS, hydrated]);
  const inventoryCount = PRODUCTS.length + types.length;
  const category = CATALOG.find((c) => c.id === cat);
  const countByCat = useMemo(() => {
    const m = {};
    // a product listed in several categories counts in each of them
    for (const p of hydrated) for (const c of new Set(p.in?.map((x) => x.c) ?? [])) m[c] = (m[c] ?? 0) + 1;
    return m;
  }, [hydrated]);

  const syncUrl = (nextCat, nextQ) => {
    const params = new URLSearchParams();
    if (nextCat && nextCat !== 'all') params.set('cat', nextCat);
    const trimmed = nextQ.trim();
    if (trimmed) params.set('q', trimmed);
    lastUrlQ.current = trimmed;
    const qs = params.toString();
    window.history.replaceState(null, '', qs ? `/products?${qs}` : '/products');
  };

  const router = useRouter();
  const setCat = (id) => {
    // categories with their own page (e.g. woven labels) open it instead of filtering here
    const href = id === 'all' ? '/products' : categoryHref(id);
    if (!href.startsWith('/products')) { router.push(href); return; }
    setGroup('all');
    setCatState(id);
    syncUrl(id, q);
  };

  const list = useMemo(() => {
    const hasQuery = !!q.trim();
    const base = ALL
      // inside a category, show each product under its group in that category
      .map((p) => (cat === 'all' ? p : { ...p, group: p.in.find((x) => x.c === cat)?.g ?? p.group }))
      .filter((p) =>
        (cat === 'all' || p.in.some((x) => x.c === cat)) &&
        (group === 'all' || p.group === group)
      );
    const l = hasQuery ? (searchItems(base, q) ?? []) : [...base];
    // filter() / searchItems() already returned a fresh array, so sorting in place is safe
    if (!hasQuery && sort === 'featured') l.sort((a, b) => b.featured - a.featured);
    if (sort === 'az') l.sort((a, b) => a.name.localeCompare(b.name));
    return l;
  }, [ALL, cat, group, q, sort]);

  const similar = useMemo(() => (q.trim() && !list.length ? findSimilarItems(PRODUCTS, q, 8) : []), [PRODUCTS, q, list.length]);

  return (
    <div className="catalog page-pad">
      <div className="container">
        <header className="cat-head" style={{ '--c': category?.color || 'var(--ink)' }}>
          <span className="eyebrow">{category ? 'Category' : 'Shop'}</span>
          <h1 className="display xl">{category ? category.name : 'All products'}</h1>
          <p className="muted">{category ? category.tagline : 'Everything we print, stitch, engrave and shoot, all in one place.'}</p>
        </header>

        <div className="cat-toolbar">
          <div className="tabs" role="tablist" ref={tabsRef}>
            <button role="tab" aria-selected={cat === 'all'} className={`tab ${cat === 'all' ? 'is-active' : ''}`} onClick={() => setCat('all')}>
              All <span>{inventoryCount}</span>
            </button>
            {CATALOG.map((c) => (
              <button key={c.id} role="tab" aria-selected={cat === c.id} className={`tab ${cat === c.id ? 'is-active' : ''}`} onClick={() => setCat(c.id)} style={{ '--c': c.color }}>
                <i className="dot" style={{ background: c.color }} />{c.short}
                <span>{countByCat[c.id] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="cat-tools">
            <form role="search" onSubmit={(e) => { e.preventDefault(); syncUrl(cat, q); e.currentTarget.querySelector('input')?.blur(); }}>
              <label className="search">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                <input type="search" value={q} onChange={(e) => { setQ(e.target.value); syncUrl(cat, e.target.value); }} placeholder="Search products…" aria-label="Search products" enterKeyHint="search" />
              </label>
            </form>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="featured">Featured</option>
              <option value="az">A to Z</option>
            </select>
          </div>
        </div>

        {category && (
          <div className="group-chips">
            <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All {category.short.toLowerCase()}</button>
            {category.groups.map((g) => (
              <button key={g.name} className={`chip ${group === g.name ? 'is-active' : ''}`} onClick={() => setGroup(g.name)}>{g.name}</button>
            ))}
          </div>
        )}

        {/* heading for the card grid (cards use h3), for screen readers and outline order */}
        <h2 className="sr-only">Products</h2>
        <p className="result-count">{list.length} product{list.length === 1 ? '' : 's'}</p>

        {list.length ? (
          <div className="p-grid" key={`${cat}-${group}-${sort}`}>
            {list.map((p, i) => <ProductCard key={p.id} p={p} i={i} eager={i < 4} />)}
          </div>
        ) : (
          <>
            <div className="empty">
              <h3>No items found{q.trim() ? ` for “${q.trim()}”` : ''}</h3>
              <p className="muted">We probably still make it. Ask us on WhatsApp{similar.length ? ' or browse similar products below.' : '.'}</p>
              <div className="empty-actions">
                <a href={waLink(q.trim() ? `Hi Dar Al Najah! Do you make ${q.trim()}?` : 'Hi Dar Al Najah! I am looking for a product.')} target="_blank" rel="noopener noreferrer" className="btn btn-ink">
                  <WhatsAppIcon size={16} /> Ask on WhatsApp
                </a>
                {q.trim() && (
                  <button type="button" className="btn btn-ghost" onClick={() => { setQ(''); syncUrl(cat, ''); }}>
                    Clear search
                  </button>
                )}
              </div>
            </div>
            {similar.length > 0 && (
              <section className="similar-wrap">
                <h2 className="wl-section-title">Similar products<span>{similar.length}</span></h2>
                <div className="p-grid">
                  {similar.map((p, i) => <ProductCard key={p.id} p={p} i={i} eager={i < 4} />)}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
