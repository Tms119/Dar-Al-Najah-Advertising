'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { showNavPreloader } from './NavigationPreloader';

const prefetched = new Set();
const MAX_PREFETCH = 30;
const HOVER_DELAY_MS = 180;

/* Link with zero-waste intent prefetching: keeps prefetch={false} on render
   so large grids never fire background requests, and only prefetches once a
   user pauses on a card (180ms hover) or presses down (pointerdown). */
export default function IntentLink({ href, onClick, onMouseEnter, onMouseLeave, onPointerDown, ...props }) {
  const router = useRouter();
  const timer = useRef(null);

  const triggerPrefetch = () => {
    if (typeof href !== 'string' || !href.startsWith('/')) return;
    if (prefetched.has(href) || prefetched.size >= MAX_PREFETCH) return;
    prefetched.add(href);
    router.prefetch(href);
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handleMouseEnter = (e) => {
    onMouseEnter?.(e);
    if (typeof href !== 'string' || prefetched.has(href) || prefetched.size >= MAX_PREFETCH) return;
    timer.current = setTimeout(triggerPrefetch, HOVER_DELAY_MS);
  };

  const handleMouseLeave = (e) => {
    onMouseLeave?.(e);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const handlePointerDown = (e) => {
    onPointerDown?.(e);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    triggerPrefetch();
  };

  const handleClick = (e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    showNavPreloader(href);
  };

  return (
    <Link
      href={href}
      prefetch={false}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      {...props}
    />
  );
}
