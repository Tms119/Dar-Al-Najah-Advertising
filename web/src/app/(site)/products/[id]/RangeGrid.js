'use client';

import Link from 'next/link';
import { useState } from 'react';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import ScrollRow from '@/components/ScrollRow';

/* A range page's types (Standard Pack, Velvet, Kraft… Business Cards) as a
   big photo grid, Exhibitions style. Each opens its own product page. */
export default function RangeGrid({ p, range }) {
  const [group, setGroup] = useState('all');
  const groups = [...new Set(range.items.map((x) => x.group).filter(Boolean))];
  const shown = range.items.filter((x) => group === 'all' || x.group === group);

  return (
    <section className="ts" id="types" style={{ '--c': p.color, '--t': p.tint }}>
      <div className="section-head" data-reveal>
        <span className="eyebrow">Our range</span>
        <h2 className="display sm">{range.items.length} types of {range.name}</h2>
      </div>

      {groups.length > 1 && (
        <ScrollRow className="group-chips ts-chips">
          <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All types</button>
          {groups.map((g) => (
            <button key={g} className={`chip ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g}</button>
          ))}
        </ScrollRow>
      )}

      <div className="ex-gallery ts-gallery" key={group}>
        {shown.map((x) => (
          <Link key={x.slug} href={`/products/${x.slug}`} className="ex-item">
            <span className="ex-media">
              {x.image
                ? <Photo src={x.image} alt={x.name} fill sizes="(max-width: 640px) 50vw, (max-width: 1180px) 50vw, 33vw" className="ex-img" />
                : <Mock shape={p.shape} color={p.color} />}
              {x.badge && <span className="ts-picked">{x.badge}</span>}
              <span className="p-cta">View <b>→</b></span>
            </span>
            <span className="ex-cap">
              <strong>{x.name}</strong>
              {x.group && <span>{x.group}</span>}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
