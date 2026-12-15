'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import Mock from './Mock';
import { useCatalog } from './CatalogProvider';
import { WhatsAppIcon } from './icons';
import { waLink } from '@/data/site';

const FLOATERS = [
  { shape: 'card', color: '#2B3BFF', cls: 'f1', depth: 30 },
  { shape: 'mug', color: '#FFB800', cls: 'f2', depth: -24 },
  { shape: 'shirt', color: '#FF3D7F', cls: 'f3', depth: 18 },
  { shape: 'sticker', color: '#00A86B', cls: 'f4', depth: -36 },
  { shape: 'bag', color: '#121212', cls: 'f5', depth: 22 },
  { shape: 'cap', color: '#2B3BFF', cls: 'f6', depth: -16 },
];


export default function Hero() {
  const ref = useRef(null);
  const { products, types = [] } = useCatalog();
  const totalCount = products.length + types.length;

  useEffect(() => {
    const el = ref.current;
    // no parallax on touch screens or low-end devices
    if (!el || window.matchMedia('(pointer: coarse)').matches || document.documentElement.hasAttribute('data-lite')) return;
    let raf = 0;
    let visible = true;
    let lastX = 0;
    let lastY = 0;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(el);
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const x = Math.max(-1, Math.min(1, (lastX - cx) / (rect.width * 0.35)));
      const y = Math.max(-1, Math.min(1, (lastY - cy) / (rect.height * 0.35)));
      el.style.setProperty('--mx', x.toFixed(3));
      el.style.setProperty('--my', y.toFixed(3));
    };
    const onMove = (e) => {
      if (!visible) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!raf) raf = requestAnimationFrame(update);
    };
    const onLeave = () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      el.style.setProperty('--mx', '0');
      el.style.setProperty('--my', '0');
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    el.addEventListener('mouseleave', onLeave, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, []);

  return (
    <section className="hero" ref={ref}>
      <div className="hero-grid-bg" aria-hidden="true" />
      <div className="reg reg-tl" aria-hidden="true" />
      <div className="reg reg-br" aria-hidden="true" />

      {FLOATERS.map((f) => (
        <div key={f.cls} className={`floater ${f.cls}`} style={{ '--depth': f.depth }} aria-hidden="true">
          <div className="floater-inner"><Mock shape={f.shape} color={f.color} /></div>
        </div>
      ))}

      <div className="hero-content">
        <span className="eyebrow hero-eyebrow">
          <i className="live-dot" /> Dubai&apos;s one stop printing solution
        </span>

        <h1 className="hero-title">
          <span className="ht-line"><span>Print that</span></span>
          <span className="ht-line">
            <span>gets</span>
            <span className="tag tag-blue">same day printing</span>
          </span>
          <span className="ht-line">
            <span className="ht-outline">noticed.</span>
            <span className="tag tag-pink">{totalCount}+ products</span>
          </span>
        </h1>

        <p className="hero-sub">
          Business cards to banners, embroidered caps to corporate gifts, all designed, printed and finished
          under one roof by <b>Dar Al Najah Advertising</b>.
        </p>

        <div className="hero-actions">
          <Link href="/products" prefetch={false} className="btn btn-ink">Browse products <span className="btn-arrow">→</span></Link>
          <a href={waLink('Hi Dar Al Najah! I would like to discuss a print job.')} target="_blank" rel="noopener noreferrer" className="btn btn-ghost"><WhatsAppIcon size={18} /> Chat on WhatsApp</a>
        </div>
      </div>
    </section>
  );
}
