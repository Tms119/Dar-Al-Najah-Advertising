'use client';

import { useLayoutEffect } from 'react';
import Link from 'next/link';
import { hideNavPreloader } from '@/components/NavigationPreloader';
import ProductDetails from './ProductDetails';
import RangeListing from './RangeListing';
import SuggestRow from './SuggestRow';
import { useCatalog } from '@/components/CatalogProvider';
import { highlightsFor } from '@/data/categoryHighlights';
import { pairsFor } from '@/data/pairings';

export default function ProductView({ result }) {
  const { products } = useCatalog();
  const productId = result?.product?.id;

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    hideNavPreloader();
  }, [productId]);

  // the product was hidden or deleted while this page was open
  if (!result || result.status !== 'ok') {
    return (
      <div className="pdp page-pad">
        <div className="container empty">
          <h1 className="display sm">This product is no longer available</h1>
          <p className="muted">It may have been updated or removed.</p>
          <Link href="/products" prefetch={false} className="btn btn-ink">Browse all products</Link>
        </div>
      </div>
    );
  }

  const { product: p, range, more = [] } = result;
  const isRange = !!range && !p.parent; // Business Cards itself
  // "More Business Cards": the other types, the same kind (group) first
  const siblings = range && p.parent
    ? [...range.items.filter((x) => x.slug !== p.id && x.group === p.rangeGroup),
       ...range.items.filter((x) => x.slug !== p.id && x.group !== p.rangeGroup)].slice(0, 10)
    : [];
  const pairs = pairsFor(p, products);
  // Never show the same product in both Similar and Often ordered together
  const pairSlugs = new Set(pairs.map((x) => x.slug));
  const similar = more.filter((x) => !pairSlugs.has(x.slug));
  return (
    <div className="pdp page-pad">
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>/</span>
          <Link href={`/products?cat=${p.category}`} prefetch={false}>{p.categoryName}</Link><span>/</span>
          {p.parent && <><Link href={`/products/${p.parent.slug}`} prefetch={false}>{p.parent.name}</Link><span>/</span></>}
          <span>{p.name}</span>
        </nav>

        {isRange ? <RangeListing p={p} range={range} pairs={pairs} key={p.id} /> : (<>
        <ProductDetails p={p} key={p.id} />
        {siblings.length > 0 && (
          <SuggestRow
            eyebrow="Compare"
            title={`More ${range.name}`}
            items={siblings}
            color={p.color}
            shape={p.shape}
            more={{ href: `/products/${range.slug}`, label: `See all ${range.items.length} ${range.name}` }}
          />
        )}
        {!range && (
          <SuggestRow eyebrow="Similar" title={`More ${p.categoryName}`} items={similar} color={p.color} shape={p.shape}
            more={{ href: `/products?cat=${p.category}`, label: `All ${p.categoryName}` }} />
        )}
        <SuggestRow eyebrow="Goes well with" title="Often ordered together" items={pairs} color={p.color} shape={p.shape} />

        <section className="pdp-info" style={{ '--c': p.color, '--t': p.tint }}>
          {highlightsFor(p.category).map(([t, d, path], i) => (
            <div key={t} className="info-card" data-reveal style={{ '--d': `${i * 80}ms` }}>
              <div className="info-top">
                <span className="info-ic">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
                </span>
                <span className="info-n">0{i + 1}</span>
              </div>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </section>
        </>)}
      </div>
    </div>
  );
}
