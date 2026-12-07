'use client';

import { useEffect, useRef, useState } from 'react';

/* A row that scrolls sideways (services chips, type tabs…). When there is
   more to the right it shows a bouncing arrow button, and the first time the
   row comes into view it slides a little to the left and back, so people
   see it moves. Arrows tap-scroll the row; nothing shows if it all fits. */
export default function ScrollRow({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEdge({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);

    // one-time nudge when the row first scrolls into view
    let timer;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce || el.scrollWidth - el.clientWidth < 8 || el.scrollLeft > 4) return;
      timer = setTimeout(() => {
        el.scrollTo({ left: 56, behavior: 'smooth' });
        timer = setTimeout(() => el.scrollTo({ left: 0, behavior: 'smooth' }), 1000);
      }, 900);
    }, { threshold: 0.8 });
    io.observe(el);

    return () => { el.removeEventListener('scroll', update); ro.disconnect(); io.disconnect(); clearTimeout(timer); };
  }, []);

  const go = (dir) => {
    const el = ref.current;
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: 'smooth' });
  };

  return (
    <div className={`srow ${edge.left ? 'has-left' : ''} ${edge.right ? 'has-right' : ''}`}>
      <Tag ref={ref} className={className} {...rest}>{children}</Tag>
      <button type="button" className="srow-btn srow-prev" aria-label="Scroll left" tabIndex={-1} onClick={() => go(-1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <button type="button" className="srow-btn srow-next" aria-label="Scroll right" tabIndex={-1} onClick={() => go(1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </div>
  );
}
