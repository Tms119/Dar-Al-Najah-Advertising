'use client';

import Link from 'next/link';
import { useState } from 'react';
import ProductCard from '@/components/ProductCard';
import SuggestRow from './SuggestRow';
import { WhatsAppIcon } from '@/components/icons';
import { waAbout } from '@/data/site';
import { highlightsFor } from '@/data/categoryHighlights';

/* A range (Business Cards, Flyers, Paper Bags…) is a listing page: its types
   as product cards, like a category. Each card opens that type's own page,
   where the customer picks size and material and sends it on WhatsApp. */
export default function RangeListing({ p, range, pairs }) {
  const [group, setGroup] = useState('all');
  const groups = [...new Set(range.items.map((x) => x.group).filter(Boolean))];
  const shown = range.items.filter((x) => group === 'all' || x.group === group);
  const count = (g) => range.items.filter((x) => x.group === g).length;
  const cards = shown.map((x) => ({
    id: x.slug, name: x.name, image: x.image, badge: x.badge,
    group: x.group || p.name, color: p.color, tint: p.tint, shape: p.shape,
  }));

  return (
    <div className="range" style={{ '--c': p.color, '--t': p.tint }}>
      <header className="cat-head" style={{ '--c': p.color }}>
        <span className="eyebrow">{p.group}</span>
        <h1 className="display xl">{p.name}</h1>
        {p.desc && <p className="muted">{p.desc}</p>}
      </header>

      {groups.length > 1 && (
        <div className="group-chips">
          <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All ({range.items.length})</button>
          {groups.map((g) => (
            <button key={g} className={`chip ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g} ({count(g)})</button>
          ))}
        </div>
      )}

      <h2 className="sr-only">{p.name} products</h2>
      <p className="result-count">{shown.length} type{shown.length === 1 ? '' : 's'} of {p.name}</p>
      <div className="p-grid" key={group}>
        {cards.map((c, i) => <ProductCard key={c.id} p={c} i={i} eager={i < 4} />)}
      </div>

      <section className="range-help">
        <div>
          <h2>Not sure which one?</h2>
          <p>Tell us what it&rsquo;s for, how many and when you need it. We&rsquo;ll suggest the right {p.name.toLowerCase()} and send a quote.</p>
        </div>
        <a className="btn btn-ink btn-wa" href={waAbout(`Hi Dar Al Najah! I need help choosing ${p.name}.`, `/products/${p.id}`)} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon size={18} /> Ask us on WhatsApp
        </a>
      </section>

      <SuggestRow eyebrow="Goes well with" title="Often ordered together" items={pairs} color={p.color} shape={p.shape} />

      <section className="pdp-info">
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
      <p className="range-back"><Link href={`/products?cat=${p.category}`} prefetch={false}>← All {p.categoryName}</Link></p>
    </div>
  );
}
