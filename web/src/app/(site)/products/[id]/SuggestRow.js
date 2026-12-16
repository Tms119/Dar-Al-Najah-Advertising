'use client';

import Link from 'next/link';
import IntentLink from '@/components/IntentLink';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import ScrollRow from '@/components/ScrollRow';

/* A sideways row of product cards under a product: "More Business Cards",
   "More Stickers & Graphics", "Goes well with". Optional last card links on. */
export default function SuggestRow({ title, eyebrow, items, color, shape, more }) {
  if (!items.length) return null;
  return (
    <section className="sg" style={{ '--c': color }}>
      <div className="section-head" data-reveal>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2 className="display sm">{title}</h2>
      </div>
      <ScrollRow className="sg-row">
        {items.map((x) => (
          <IntentLink key={x.slug} href={`/products/${x.slug}`} className="sg-card">
            <span className="sg-media">
              {x.image
                ? <Photo src={x.image} alt="" fill sizes="(max-width: 640px) 60vw, 260px" className="sg-img" />
                : <Mock shape={x.shape ?? shape} color={x.color ?? color} />}
            </span>
            <span className="sg-name">{x.name}</span>
            {x.note && <span className="sg-note">{x.note}</span>}
          </IntentLink>
        ))}
        {more && (
          <Link href={more.href} prefetch={false} className="sg-card sg-all">
            <span className="sg-all-in">{more.label} <b aria-hidden="true">→</b></span>
          </Link>
        )}
      </ScrollRow>
    </section>
  );
}
