'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Photo from './Photo';
import IntentLink from './IntentLink';
import { useCatalog } from './CatalogProvider';
import { EXHIBITION_PHOTOS } from '@/data/exhibitions';

const AUTOPLAY_MS = 2800;
const SWIPE_THRESHOLD = 48;

export default function PromoBannerSlider({ compact = false }) {
  const { categories, products, heroSlides = [] } = useCatalog();
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState('idle'); // 'idle' | 'up' | 'reset' | 'down'
  const [paused, setPaused] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const sliderRef = useRef(null);
  const pointer = useRef({ active: false, id: null, startX: 0, startY: 0, locked: null, moved: false });
  const wheelCooldown = useRef(0);
  const timers = useRef([]);

  const clearAnimTimers = useCallback(() => {
    for (const id of timers.current) {
      clearTimeout(id);
      cancelAnimationFrame(id);
    }
    timers.current = [];
  }, []);

  const catImg = (id) => categories.find((c) => c.id === id)?.image ?? null;
  const prodImg = (id) => products.find((p) => p.id === id)?.image ?? null;

  const defaultSlides = [
    {
      id: 'gifts',
      eyebrow: 'Corporate Branding',
      title: 'Corporate Gifts & Bags',
      short: 'Gifts',
      subtitle: 'Branded gifts, executive kits and custom packaging your clients will actually remember.',
      cta: 'Explore Gifts',
      href: '/products?cat=gifts',
      image: prodImg('corporate-kit') || catImg('gifts'),
      color: '#F8991D',
      tint: '#FFF3DC',
      spec: 'UV · LASER · FOIL',
    },
    {
      id: 'signboards',
      eyebrow: 'Indoor & Outdoor',
      title: 'Signboards & 3D Signs',
      short: 'Signboards',
      subtitle: 'Backlit 3D letters, LED light boxes, neon signs and wayfinding fabricated & installed across the UAE.',
      cta: 'Explore Signboards',
      href: '/products?cat=signboards',
      image: catImg('signboards') || prodImg('backlit-3d-signage'),
      color: '#E63946',
      tint: '#FDE6E8',
      spec: 'LED · 3D ACRYLIC',
    },
    {
      id: 'digital-offset',
      eyebrow: 'Same-Day & Bulk Runs',
      title: 'Digital & Offset Printing',
      short: 'Printing',
      subtitle: 'Crisp business cards, flyers, booklets and corporate stationery printed under one roof in Dubai.',
      cta: 'Explore Printing',
      href: '/products?cat=digital-offset-printing',
      image: catImg('digital-offset-printing') || prodImg('business-cards'),
      color: '#0E9F8E',
      tint: '#E0F5F2',
      spec: 'CMYK · 300 DPI',
    },
    {
      id: 'woven-labels',
      eyebrow: 'Apparel & Fashion',
      title: 'Custom Woven Labels',
      short: 'Woven Labels',
      subtitle: 'Damask, satin and cotton clothing labels woven to your exact brand colours and fold style.',
      cta: 'Explore Woven Labels',
      href: '/woven-labels',
      image: catImg('woven-labels') || prodImg('woven-label-manufacturer'),
      color: '#6C2BD9',
      tint: '#EFE9FF',
      spec: 'DAMASK · SATIN',
    },
    {
      id: 'exhibitions',
      eyebrow: 'Trade Shows & Launches',
      title: 'Exhibition Stands & Displays',
      short: 'Exhibitions',
      subtitle: 'Custom booths, pop-up backdrops, flags and roll-ups built to turn heads at every Dubai event.',
      cta: 'View Exhibitions',
      href: '/exhibitions',
      image: EXHIBITION_PHOTOS[0]?.src ?? prodImg('pop-up-stands'),
      color: '#21AAE1',
      tint: '#E2F4FC',
      spec: 'LARGE FORMAT',
    },
  ];

  const slides = heroSlides.length > 0 ? heroSlides : defaultSlides;
  const total = slides.length;
  const safeIndex = index % total;

  const goTo = useCallback((getNext) => {
    if (total <= 1) return;
    if (!compact) {
      setIndex((i) => (typeof getNext === 'function' ? getNext(i) : getNext));
      return;
    }
    clearAnimTimers();
    setStage('up');
    // 1. Retract sheet up into the dark printer slot (420ms)
    const t1 = setTimeout(() => {
      setIndex((i) => {
        const nextIdx = typeof getNext === 'function' ? getNext(i) : getNext;
        return ((nextIdx % total) + total) % total;
      });
      setStage('reset');
      // 2. Brief pause inside the slot (100ms), then print downward (650ms)
      const t2 = setTimeout(() => {
        const raf = requestAnimationFrame(() => {
          setStage('down');
          const t3 = setTimeout(() => setStage('idle'), 680);
          timers.current.push(t3);
        });
        timers.current.push(raf);
      }, 100);
      timers.current.push(t2);
    }, 420);
    timers.current.push(t1);
  }, [compact, total, clearAnimTimers]);

  const next = useCallback(() => goTo((i) => (i + 1) % total), [goTo, total]);
  const prev = useCallback(() => goTo((i) => (i - 1 + total) % total), [goTo, total]);

  useEffect(() => clearAnimTimers, [clearAnimTimers]);

  useEffect(() => {
    if (paused || dragging || stage !== 'idle' || total <= 1) return undefined;
    const t = setTimeout(next, AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [paused, dragging, stage, safeIndex, total, next]);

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

  const active = slides[safeIndex];

  if (compact) {
    return (
      <div
        ref={sliderRef}
        className={`press-feeder ${dragging ? 'is-dragging' : ''}`}
        style={{ '--c': active.color }}
        role="region"
        aria-roledescription="carousel"
        aria-label="Bestsellers showcase"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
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
        {/* Top printer / dispenser housing */}
        <div className="press-head">
          <div className="press-head-left">
            <span className="press-cmyk" aria-hidden="true">
              <i style={{ background: '#21AAE1' }} />
              <i style={{ background: '#FF3D7F' }} />
              <i style={{ background: '#FFB800' }} />
              <i style={{ background: '#ffffff' }} />
            </span>
            <span className="press-label">BESTSELLERS</span>
          </div>
          <span className="press-counter">{String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</span>
        </div>

        {/* Recessed dark slot with live 2.8s progress bar */}
        <div className="press-slot" aria-hidden="true">
          <span
            key={`${active.id}-${safeIndex}`}
            className={`press-slot-progress ${paused || dragging ? 'is-paused' : ''}`}
            style={{ '--dur': `${AUTOPLAY_MS}ms` }}
          />
        </div>

        {/* Paper tray viewport: sheet retracts UP into slot, then new sheet prints DOWN */}
        <div className="press-tray">
          <div
            className={`press-sheet stage-${stage}`}
            style={dragging ? { transform: `translate3d(${dragX * 0.45}px, 0, 0)`, transition: 'none' } : undefined}
          >
            <div className="press-sheet-meta">
              <span className="press-sheet-cat">
                <i className="promo-dot-ic" aria-hidden="true" />
                {active.eyebrow}
              </span>
              <span className="press-sheet-spec">{active.spec}</span>
            </div>

            <div className="press-sheet-photo">
              {active.image && (
                <Photo
                  src={active.image}
                  alt={active.title}
                  fill
                  eager
                  sizes="(max-width: 960px) 100vw, 42vw"
                  className="promo-img"
                />
              )}
              {total > 1 && (
                <>
                  <button type="button" className="press-photo-nav press-photo-prev" onClick={prev} aria-label="Previous product">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
                  </button>
                  <button type="button" className="press-photo-nav press-photo-next" onClick={next} aria-label="Next product">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
                  </button>
                </>
              )}
            </div>

            <div className="press-sheet-body">
              <h2 className="press-sheet-title">{active.title}</h2>
              <p className="press-sheet-sub">{active.subtitle}</p>
            </div>

            <div className="press-sheet-foot">
              <IntentLink href={active.href} className="press-sheet-cta" draggable={false}>
                {active.cta} <span className="btn-arrow" aria-hidden="true">→</span>
              </IntentLink>
              {total > 1 && (
                <div className="press-tabs" role="tablist" aria-label="Switch featured product">
                  {slides.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={i === safeIndex}
                      className={`press-tab ${i === safeIndex ? 'is-active' : ''}`}
                      style={{ '--tc': s.color }}
                      onClick={() => { if (i !== safeIndex) goTo(i); }}
                    >
                      {s.short}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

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

          <button type="button" className="promo-nav promo-prev" onClick={prev} aria-label="Previous slide">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <button type="button" className="promo-nav promo-next" onClick={next} aria-label="Next slide">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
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
