'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Photo from './Photo';
import IntentLink from './IntentLink';
import { useCatalog } from './CatalogProvider';
import { EXHIBITION_PHOTOS } from '@/data/exhibitions';

const AUTOPLAY_MS = 5500;

export default function PromoBannerSlider() {
  const { categories, products } = useCatalog();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);

  const catImg = (id) => categories.find((c) => c.id === id)?.image ?? null;
  const prodImg = (id) => products.find((p) => p.id === id)?.image ?? null;

  const slides = [
    {
      id: 'gifts',
      eyebrow: 'Corporate Branding',
      title: 'Corporate Gifts & Bags',
      subtitle: 'Branded gifts, executive kits and custom packaging your clients will actually remember.',
      cta: 'Explore Gifts',
      href: '/products?cat=gifts',
      image: prodImg('corporate-kit') || catImg('gifts'),
      color: '#F8991D',
      tint: '#FFF3DC',
    },
    {
      id: 'signboards',
      eyebrow: 'Indoor & Outdoor',
      title: 'Signboards & 3D Signs',
      subtitle: 'Backlit 3D letters, LED light boxes, neon signs and wayfinding fabricated & installed across the UAE.',
      cta: 'Explore Signboards',
      href: '/products?cat=signboards',
      image: catImg('signboards') || prodImg('backlit-3d-signage'),
      color: '#E63946',
      tint: '#FDE6E8',
    },
    {
      id: 'digital-offset',
      eyebrow: 'Same-Day & Bulk Runs',
      title: 'Digital & Offset Printing',
      subtitle: 'Crisp business cards, flyers, booklets and corporate stationery printed under one roof in Dubai.',
      cta: 'Explore Printing',
      href: '/products?cat=digital-offset-printing',
      image: catImg('digital-offset-printing') || prodImg('business-cards'),
      color: '#0E9F8E',
      tint: '#E0F5F2',
    },
    {
      id: 'woven-labels',
      eyebrow: 'Apparel & Fashion',
      title: 'Custom Woven Labels',
      subtitle: 'Damask, satin and cotton clothing labels woven to your exact brand colours and fold style.',
      cta: 'Explore Woven Labels',
      href: '/woven-labels',
      image: catImg('woven-labels') || prodImg('woven-label-manufacturer'),
      color: '#6C2BD9',
      tint: '#EFE9FF',
    },
    {
      id: 'exhibitions',
      eyebrow: 'Trade Shows & Launches',
      title: 'Exhibition Stands & Displays',
      subtitle: 'Custom booths, pop-up backdrops, flags and roll-ups built to turn heads at every Dubai event.',
      cta: 'View Exhibitions',
      href: '/exhibitions',
      image: EXHIBITION_PHOTOS[0]?.src ?? prodImg('pop-up-stands'),
      color: '#21AAE1',
      tint: '#E2F4FC',
    },
  ];

  const total = slides.length;
  const next = useCallback(() => setIndex((i) => (i + 1) % total), [total]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + total) % total), [total]);

  useEffect(() => {
    if (paused) return undefined;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;
    const t = setInterval(next, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [paused, next]);

  const onTouchStart = (e) => {
    touchX.current = e.touches?.[0]?.clientX ?? null;
  };
  const onTouchEnd = (e) => {
    if (touchX.current === null) return;
    const dx = (e.changedTouches?.[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 42) {
      if (dx < 0) next();
      else prev();
    }
  };

  const active = slides[index];

  return (
    <section
      className="promo-slider-section"
      aria-roledescription="carousel"
      aria-label="Featured print categories"
    >
      <div className="container">
        <div
          className="promo-slider"
          style={{ '--c': active.color, '--t': active.tint }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') next();
            if (e.key === 'ArrowLeft') prev();
          }}
        >
          <div className="promo-track" style={{ transform: `translate3d(-${index * 100}%, 0, 0)` }}>
            {slides.map((s, i) => (
              <div
                key={s.id}
                className="promo-slide"
                style={{ '--c': s.color, '--t': s.tint }}
                aria-hidden={i !== index}
              >
                <div className="promo-copy">
                  <span className="promo-eyebrow">
                    <span className="promo-count">{String(i + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</span>
                    <i className="promo-dot-ic" aria-hidden="true" />
                    {s.eyebrow}
                  </span>
                  <h2 className="promo-title">{s.title}</h2>
                  <p className="promo-sub">{s.subtitle}</p>
                  <div className="promo-actions">
                    <IntentLink href={s.href} className="promo-cta" tabIndex={i === index ? 0 : -1}>
                      {s.cta} <span className="btn-arrow" aria-hidden="true">→</span>
                    </IntentLink>
                  </div>
                </div>
                <div className="promo-media-wrap">
                  <div className="promo-media">
                    {s.image && (
                      <Photo
                        src={s.image}
                        alt={s.title}
                        fill
                        eager={i === 0}
                        sizes="(max-width: 820px) 100vw, 48vw"
                        className="promo-img"
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            className="promo-nav promo-prev"
            onClick={prev}
            aria-label="Previous slide"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            className="promo-nav promo-next"
            onClick={next}
            aria-label="Next slide"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>

          <div className="promo-dots" role="tablist" aria-label="Choose a slide">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Slide ${i + 1}: ${s.title}`}
                className={`promo-dot ${i === index ? 'is-active' : ''}`}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
