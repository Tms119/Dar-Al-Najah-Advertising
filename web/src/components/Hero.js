'use client';

import Link from 'next/link';
import { useCatalog } from './CatalogProvider';
import { WhatsAppIcon } from './icons';
import { waLink } from '@/data/site';
import PromoBannerSlider from './PromoBannerSlider';

export default function Hero() {
  const { products, types = [] } = useCatalog();
  const totalCount = products.length + types.length;

  return (
    <section className="hero hero-split">
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="reg reg-tl" aria-hidden="true" />
      <div className="reg reg-br" aria-hidden="true" />

      <div className="container hero-split-grid">
        <div className="hero-content">
          <span className="eyebrow hero-eyebrow">
            <i className="live-dot" /> Dubai&apos;s one stop printing solution
          </span>

          <h1 className="hero-title">
            <span className="ht-line"><span>Print that</span></span>
            <span className="ht-line ht-with-tag">
              <span>gets</span>
              <span className="tag tag-blue">same day printing</span>
            </span>
            <span className="ht-line ht-with-tag">
              <span className="ht-outline">noticed.</span>
              <span className="tag tag-pink">{totalCount}+ products</span>
            </span>
          </h1>

          <div className="hero-mobile-tags" aria-hidden="true">
            <span className="tag tag-blue">same day printing</span>
            <span className="tag tag-pink">{totalCount}+ products</span>
          </div>

          <p className="hero-sub">
            Business cards to banners, embroidered caps to corporate gifts, all designed, printed and finished
            under one roof by <b>Dar Al Najah Advertising</b>.
          </p>

          <div className="hero-actions">
            <Link href="/products" prefetch={false} className="btn btn-ink">Browse products <span className="btn-arrow">→</span></Link>
            <a href={waLink('Hi Dar Al Najah! I would like to discuss a print job.')} target="_blank" rel="noopener noreferrer" className="btn btn-ghost"><WhatsAppIcon size={18} /> Chat on WhatsApp</a>
          </div>
        </div>

        <PromoBannerSlider compact />
      </div>
    </section>
  );
}
