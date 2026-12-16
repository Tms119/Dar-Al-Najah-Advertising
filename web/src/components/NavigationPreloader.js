'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const listeners = new Set();

export function showNavPreloader(href) {
  if (typeof window === 'undefined' || typeof href !== 'string' || !href.startsWith('/')) return;
  const current = window.location.pathname + window.location.search;
  if (href === current) return;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const key = `${window.location.pathname}?${window.location.search.replace(/^\?/, '')}`;
  for (const fn of listeners) fn(key);
}

export default function NavigationPreloader() {
  const [shownForRoute, setShownForRoute] = useState(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams?.toString() || ''}`;
  const visible = shownForRoute !== null && shownForRoute === routeKey;

  useEffect(() => {
    listeners.add(setShownForRoute);
    const hide = () => setShownForRoute(null);
    window.addEventListener('popstate', hide);
    return () => {
      listeners.delete(setShownForRoute);
      window.removeEventListener('popstate', hide);
    };
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const t = setTimeout(() => setShownForRoute(null), 6000);
    return () => clearTimeout(t);
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="nav-preloader" role="status" aria-live="polite" aria-label="Loading page">
      <div className="route-progress" aria-hidden="true" />
      <div className="nav-preloader-box">
        <span className="nav-preloader-ring" aria-hidden="true" />
        <span className="nav-preloader-text">Loading…</span>
      </div>
    </div>
  );
}
