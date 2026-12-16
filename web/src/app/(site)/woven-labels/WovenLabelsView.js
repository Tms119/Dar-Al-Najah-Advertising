'use client';

import Photo from '@/components/Photo';
import Link from 'next/link';
import { useLayoutEffect, useMemo, useState } from 'react';
import Mock from '@/components/Mock';
import { useCatalog } from '@/components/CatalogProvider';
import { WhatsAppIcon } from '@/components/icons';
import { categoryHref, waAbout, waLink } from '@/data/site';
import { findSimilarItems, hydrateSearchItems, searchItems } from '@/lib/productSearch';
import { useTabsRow } from '@/lib/useTabsRow';
import { hideNavPreloader } from '@/components/NavigationPreloader';

/* Woven Labels: same layout as the other category pages (header, category
   tabs, search, group chips), with each label shown with its description.
   Products come from the catalogue (cached on the server for a few minutes). */

function LabelCard({ p, i, color, tint, eager = false }) {
  return (
    <article className="p-card wl-card" data-reveal style={{ '--d': `${(i % 3) * 70}ms`, '--c': color, '--t': tint }}>
      <Link href={`/products/${p.slug}`} prefetch={false} className={`p-card-media ${p.image ? 'has-photo' : ''}`}>
        {p.badge && <span className="p-badge">{p.badge}</span>}
        {p.image ? (
          <Photo src={p.image} alt={p.name} fill eager={eager} sizes="(max-width: 640px) 100vw, (max-width: 1180px) 50vw, 33vw" className="p-photo" />
        ) : (
          <Mock shape={p.shape} color={color} className="p-mock" title={p.name} />
        )}
        <span className="p-cta">View <b>↗</b></span>
      </Link>
      <div className="p-card-body">
        <h3><Link href={`/products/${p.slug}`} prefetch={false}>{p.name}</Link></h3>
        <p className="wl-desc">{p.desc}</p>
        <a className="wl-ask" href={waAbout(`Hi Dar Al Najah! I'm interested in ${p.name}.`, `/products/${p.slug}`)} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon size={15} /> Ask on WhatsApp
        </a>
      </div>
    </article>
  );
}

export default function WovenLabelsView({ page }) {
  const { categories, products, types = [] } = useCatalog();
  const [group, setGroup] = useState('all');
  const [q, setQ] = useState('');
  const tabsRef = useTabsRow();

  useLayoutEffect(() => {
    hideNavPreloader();
  }, []);

  const allItems = useMemo(() => hydrateSearchItems(products, types), [products, types]);
  const inventoryCount = products.length + types.length;
  const countByCat = useMemo(() => {
    const m = {};
    for (const p of allItems) for (const c of new Set(p.in?.map((x) => x.c) ?? [])) m[c] = (m[c] ?? 0) + 1;
    return m;
  }, [allItems]);

  const sections = useMemo(() => {
    if (!page) return [];
    const hasQ = !!q.trim();
    return page.sections
      .filter((s) => group === 'all' || s.name === group)
      .map((s) => {
        if (!hasQ) return s;
        const withGroup = s.items.map((p) => ({ ...p, group: s.name }));
        return { ...s, items: searchItems(withGroup, q) ?? [] };
      })
      .filter((s) => s.items.length);
  }, [page, group, q]);

  const allLabels = useMemo(
    () => (page ? page.sections.flatMap((s) => s.items.map((p) => ({ ...p, group: s.name }))) : []),
    [page],
  );
  const similar = useMemo(
    () => (q.trim() && !sections.length ? findSimilarItems(allLabels, q, 6) : []),
    [allLabels, q, sections.length],
  );

  if (!page) return null;
  const shown = sections.reduce((a, s) => a + s.items.length, 0);

  return (
    <div className="catalog page-pad">
      <div className="container">
        <header className="cat-head" style={{ '--c': page.color }}>
          <span className="eyebrow">Category</span>
          <h1 className="display xl">{page.name}</h1>
          <p className="muted">{page.tagline}</p>
        </header>

        <div className="cat-toolbar">
          <nav className="tabs" aria-label="Categories" ref={tabsRef}>
            <Link href="/products" prefetch={false} className="tab">All <span>{inventoryCount}</span></Link>
            {categories.map((c) => (
              <Link key={c.id} href={categoryHref(c.id)} prefetch={false} className={`tab ${c.id === page.slug ? 'is-active' : ''}`} aria-current={c.id === page.slug ? 'page' : undefined} style={{ '--c': c.color }}>
                <i className="dot" style={{ background: c.color }} />{c.short}
                <span>{countByCat[c.id] ?? 0}</span>
              </Link>
            ))}
          </nav>
          <div className="cat-tools wl-tools">
            <form role="search" onSubmit={(e) => { e.preventDefault(); e.currentTarget.querySelector('input')?.blur(); }}>
              <label className="search">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search labels…" aria-label="Search labels" enterKeyHint="search" />
              </label>
            </form>
          </div>
        </div>

        <div className="group-chips">
          <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All labels</button>
          {page.sections.map((s) => (
            <button key={s.name} className={`chip ${group === s.name ? 'is-active' : ''}`} onClick={() => setGroup(s.name)}>{s.name}</button>
          ))}
        </div>

        <p className="result-count">{shown} label{shown === 1 ? '' : 's'}</p>

        {sections.length ? sections.map((s, si) => (
          <section key={s.name} className="wl-section">
            <h2 className="wl-section-title">{s.name}<span>{s.items.length}</span></h2>
            <div className="p-grid wl-grid">
              {s.items.map((p, i) => <LabelCard key={p.slug} p={p} i={i} color={page.color} tint={page.tint} eager={si === 0 && i < 3} />)}
            </div>
          </section>
        )) : (
          <>
            <div className="empty">
              <h3>No items found{q.trim() ? ` for “${q.trim()}”` : ''}</h3>
              <p className="muted">We probably still make it. Ask us on WhatsApp{similar.length ? ' or browse similar labels below.' : '.'}</p>
              <div className="empty-actions">
                <a href={waLink(q.trim() ? `Hi Dar Al Najah! Do you make ${q.trim()}?` : 'Hi Dar Al Najah! I am looking for woven labels.')} target="_blank" rel="noopener noreferrer" className="btn btn-ink">
                  <WhatsAppIcon size={16} /> Ask on WhatsApp
                </a>
                {q.trim() && (
                  <button type="button" className="btn btn-ghost" onClick={() => setQ('')}>
                    Clear search
                  </button>
                )}
              </div>
            </div>
            {similar.length > 0 && (
              <section className="similar-wrap">
                <h2 className="wl-section-title">Similar labels<span>{similar.length}</span></h2>
                <div className="p-grid wl-grid">
                  {similar.map((p, i) => <LabelCard key={p.slug} p={p} i={i} color={page.color} tint={page.tint} eager={i < 3} />)}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
