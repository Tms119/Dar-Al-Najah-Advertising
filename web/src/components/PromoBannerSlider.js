'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Photo from './Photo';
import IntentLink from './IntentLink';
import { useCatalog } from './CatalogProvider';
import { EXHIBITION_PHOTOS } from '@/data/exhibitions';

const AUTOPLAY_MS = 5500;
const SWIPE_THRESHOLD = 48;

export default function PromoBannerSlider() {
  const { categories, products } = useCatalog();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const sliderRef = useRef(null);
  const pointer = useRef({ active: false, id: null, startX: 0, startY: 0, locked: null, moved: false });
  const wheelCooldown = useRef(0);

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
    if (paused || dragging) return undefined;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;
    const t = setInterval(next, AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [paused, dragging, next]);

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('button')) return;
    pointer.current = {
      active: true,
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: null,
      moved: false,
    };
  };

  const onPointerMove = (e) => {
    const p = pointer.current;
    if (!p.active || p.id !== e.pointerId) return;
    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;
    if (!p.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      p.locked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (p.locked === 'x') {
        sliderRef.current?.setPointerCapture?.(e.pointerId);
        setDragging(true);
      } else {
        p.active = false;
        return;
      }
    }
    if (p.locked === 'x') {
      p.moved = true;
      setDragX(dx);
    }
  };

  const finishDrag = (e) => {
    const p = pointer.current;
    if (!p.active || (e && p.id !== e.pointerId)) return;
    const dx = e ? e.clientX - p.startX : dragX;
    if (p.locked === 'x') {
      sliderRef.current?.releasePointerCapture?.(p.id);
      if (dx <= -SWIPE_THRESHOLD) next();
      else if (dx >= SWIPE_THRESHOLD) prev();
    }
    p.active = false;
    p.locked = null;
    setDragging(false);
    setDragX(0);
  };

  const onClickCapture = (e) => {
    if (pointer.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      pointer.current.moved = false;
    }
  };

  const onWheel = (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 24) return;
    const now = Date.now();
    if (now < wheelCooldown.current) return;
    wheelCooldown.current = now + 520;
    if (e.deltaX > 0) next();
    else prev();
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
          ref={sliderRef}
          className={`promo-slider ${dragging ? 'is-dragging' : ''}`}
          style={{ '--c': active.color, '--t': active.tint }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClickCapture={onClickCapture}
          onWheel={onWheel}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') next();
            if (e.key === 'ArrowLeft') prev();
          }}
        >
          <div
            className="promo-track"
            style={{
              transform: `translate3d(calc(-${index * 100}% + ${dragX}px), 0, 0)`,
              transition: dragging ? 'none' : undefined,
            }}
          >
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
                    <IntentLink href={s.href} className="promo-cta" tabIndex={i === index ? 0 : -1} draggable={false}>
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
