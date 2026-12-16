'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const listeners = new Set();

function emit(action) {
  for (const fn of listeners) fn(action);
}

export function showNavPreloader(href) {
  if (typeof window === 'undefined' || typeof href !== 'string' || !href.startsWith('/')) return;
  const current = window.location.pathname + window.location.search;
  if (href === current) return;
  emit({ type: 'show', target: href });
}

export function hideNavPreloader() {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, behavior: 'instant' });
  emit({ type: 'ready' });
}

const DATA_ROUTES = ['/products', '/woven-labels'];
const isDataRoute = (path) => DATA_ROUTES.some((r) => path === r || path.startsWith(`${r}/`));

export default function NavigationPreloader() {
  const [phase, setPhase] = useState('idle'); // 'idle' | 'showing' | 'fading'
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() || ''}`;
  const lastRoute = useRef(routeKey);
  const timers = useRef([]);

  const clearTimers = () => {
    for (const id of timers.current) {
      clearTimeout(id);
      cancelAnimationFrame(id);
    }
    timers.current = [];
  };

  useEffect(() => {
    const startFadeOut = () => {
      clearTimers();
      window.scrollTo({ top: 0, behavior: 'instant' });
      const raf1 = requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        const raf2 = requestAnimationFrame(() => {
          setPhase((p) => (p === 'idle' ? 'idle' : 'fading'));
          const done = setTimeout(() => setPhase('idle'), 200);
          timers.current.push(done);
        });
        timers.current.push(raf2);
      });
      timers.current.push(raf1);
    };

    const handle = (action) => {
      if (action.type === 'show') {
        clearTimers();
        setPhase('showing');
      } else if (action.type === 'ready') {
        startFadeOut();
      }
    };

    listeners.add(handle);
    const onPop = () => {
      clearTimers();
      setPhase('idle');
    };
    window.addEventListener('popstate', onPop);
    return () => {
      listeners.delete(handle);
      window.removeEventListener('popstate', onPop);
      clearTimers();
    };
  }, []);

  // For non-data routes (e.g. /contact, /exhibitions), dismiss when route changes
  useEffect(() => {
    if (lastRoute.current === routeKey) return;
    lastRoute.current = routeKey;
    if (!isDataRoute(pathname)) {
      emit({ type: 'ready' });
    }
  }, [routeKey, pathname]);

  // Safety fallback so preloader can never get stuck
  useEffect(() => {
    if (phase !== 'showing') return undefined;
    const t = setTimeout(() => setPhase('idle'), 8000);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === 'idle') return null;

  return (
    <div
      className={`nav-preloader ${phase === 'fading' ? 'is-fading' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="route-progress" aria-hidden="true" />
      <div className="nav-preloader-box">
        <span className="nav-preloader-ring" aria-hidden="true" />
        <span className="nav-preloader-text">Loading…</span>
      </div>
    </div>
  );
}
