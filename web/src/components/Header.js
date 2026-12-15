'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { categoryHref, waAbout, waLink } from '@/data/site';
import { findSimilarItems, hydrateSearchItems, searchItems } from '@/lib/productSearch';
import { WhatsAppIcon } from './icons';
import { useCatalog } from './CatalogProvider';
import Logo from './Logo';
import Photo from './Photo';
import Mock from './Mock';
import { EXHIBITION, withExhibitions } from '@/data/exhibitions';

/* Categories that also get their own pill next to Services, in this order. */
const PINNED = ['digital-offset-printing', 'woven-labels'];

const MEGA_LIMIT = 8; // per group; the rest are behind "See all"

function DesktopResultList({ items, onPick }) {
  return (
    <ul>
      {items.map((it) => (
        <li key={it.id}>
          <Link href={`/products/${it.id}`} prefetch={false} onClick={onPick}>
            <span className="h-res-img">
              {it.image ? <Photo src={it.image} alt="" fill sizes="96px" className="m-tile-photo" /> : <Mock shape={it.shape} color={it.color} />}
            </span>
            <span className="h-res-txt"><b>{it.name}</b><small>{it.categoryName}</small></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MobileTileGrid({ items }) {
  return (
    <div className="m-tiles">
      {items.map((it) => (
        <Link key={it.id} href={`/products/${it.id}`} prefetch={false} className="m-tile" style={{ '--c': it.color }}>
          <span className="m-tile-img">
            {it.image
              ? <Photo src={it.image} alt="" fill sizes="110px" className="m-tile-photo" />
              : <Mock shape={it.shape} color={it.color} />}
          </span>
          <span className="m-tile-name">{it.name}</span>
        </Link>
      ))}
    </div>
  );
}

export default function Header() {
  const { categories: CATALOG, products, types = [] } = useCatalog();
  // search covers products and the types inside each range (Velvet Business Cards…)
  const ALL = useMemo(() => hydrateSearchItems(products, types), [products, types]);
  const [mega, setMega] = useState(null); // 'services' when the menu is open
  const [svc, setSvc] = useState(null); // service previewed in the menu
  const [peek, setPeek] = useState(null); // product hovered in the menu: its photo shows in the panel
  const [open, setOpen] = useState(false);
  const [mobileCat, setMobileCat] = useState(null);
  const [mq, setMq] = useState(''); // phone menu search
  const [dq, setDq] = useState(''); // laptop header search
  const [dOpen, setDOpen] = useState(false);
  const dRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentCat = searchParams.get('cat');
  const routeKey = `${pathname}?${searchParams.toString()}`;

  // Signed-in staff get a Dashboard pill via lightweight client cookie flag,
  // costing public visitors zero auth or database calls.
  const isStaff = useSyncExternalStore(
    () => () => {},
    () => document.cookie.split('; ').includes('dan_staff=1'),
    () => false,
  );

  // close menus on navigation (reset during render, not in an effect: no extra paint)
  const [shownRoute, setShownRoute] = useState(routeKey);
  if (routeKey !== shownRoute) { setShownRoute(routeKey); setOpen(false); setMega(null); setMq(''); setDq(''); setDOpen(false); }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; }, [open]);
  useEffect(() => {
    if (!dOpen) return;
    const onDown = (e) => { if (!dRef.current?.contains(e.target)) setDOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setDOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [dOpen]);

  const SERVICES = withExhibitions(CATALOG);
  const active = mega ? (SERVICES.find((c) => c.id === svc) ?? SERVICES[0]) : null;
  const shown = peek && active?.groups.some((g) => g.items.includes(peek)) ? peek : null;
  const hrefOf = (c) => c.href ?? categoryHref(c.id);
  // phone menu: the category shown in the right-hand pane (first one by default)
  const mCat = SERVICES.find((c) => !c.href && c.id === mobileCat) ?? SERVICES.find((c) => !c.href);
  const found = useMemo(() => searchItems(ALL, mq), [ALL, mq]);
  const dFound = useMemo(() => searchItems(ALL, dq), [ALL, dq]);
  const mSimilar = useMemo(() => (found && !found.length ? findSimilarItems(ALL, mq, 6) : []), [ALL, found, mq]);
  const dSimilar = useMemo(() => (dFound && !dFound.length ? findSimilarItems(ALL, dq, 5) : []), [ALL, dFound, dq]);

  const submitSearch = (e, raw, closeFn) => {
    e.preventDefault();
    const term = raw.trim();
    if (!term) return;
    closeFn();
    setDq('');
    setMq('');
    e.currentTarget.querySelector('input')?.blur();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    router.push(`/products?q=${encodeURIComponent(term)}`);
  };

  // Hover intent: wait a moment before closing, so moving the mouse from a
  // pill down into the dropdown (or a slightly wobbly path) doesn't close it.
  const closeTimer = useRef(null);
  const cancelClose = () => { clearTimeout(closeTimer.current); };
  const openMega = (id) => { cancelClose(); setMega(id); };
  const closeMegaSoon = () => { cancelClose(); closeTimer.current = setTimeout(() => setMega(null), 220); };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // Any link clicked in a menu closes it. A link to the page you're already on
  // doesn't navigate (so the pathname check above never fires): scroll to top instead.
  const onMenuLinkClick = (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    cancelClose(); setMega(null); setOpen(false);
    const url = new URL(a.href, window.location.href);
    if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.search === window.location.search && !url.hash) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`} onMouseLeave={closeMegaSoon} onMouseEnter={cancelClose}>
      <div className="header-bar">
        <Logo />

        <nav className="nav-pills" aria-label="Main">
          <button
            className={`pill ${mega ? 'is-active' : ''}`}
            onMouseEnter={() => openMega('services')}
            onFocus={() => openMega('services')}
            onClick={() => setMega(mega ? null : 'services')}
            aria-expanded={!!mega}
          >
            <i className="dot" style={{ background: 'var(--brand-orange)' }} />Services <svg className="pill-caret" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {PINNED.map((id) => CATALOG.find((c) => c.id === id)).filter(Boolean).map((c) => {
            const href = categoryHref(c.id);
            const here = href.startsWith('/products?') ? pathname === '/products' && currentCat === c.id : pathname.startsWith(href);
            return (
              <Link key={c.id} className={`pill ${here ? 'is-active' : ''}`} href={href} prefetch={false} aria-current={here ? 'page' : undefined} onMouseEnter={() => { cancelClose(); setMega(null); }}>
                <i className="dot" style={{ background: c.color }} />{c.short}
              </Link>
            );
          })}
          <Link className={`pill ${pathname.startsWith('/exhibitions') ? 'is-active' : ''}`} href="/exhibitions" aria-current={pathname.startsWith('/exhibitions') ? 'page' : undefined} onMouseEnter={() => { cancelClose(); setMega(null); }}><i className="dot" style={{ background: EXHIBITION.color }} />Exhibitions</Link>
          <Link className="pill" href="/products" prefetch={false} onMouseEnter={() => { cancelClose(); setMega(null); }}>All products</Link>
        </nav>

        <div className={`header-right ${isStaff ? 'has-dash' : ''}`}>
          <div className={`h-search ${dOpen ? 'is-open' : ''}`} ref={dRef}>
            <form role="search" onSubmit={(e) => submitSearch(e, dq, () => setDOpen(false))}>
              <label className="h-search-box">
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                <input type="search" value={dq} onChange={(e) => { setDq(e.target.value); setDOpen(true); }} onFocus={() => setDOpen(true)} placeholder="Search products…" aria-label="Search products" enterKeyHint="search" />
              </label>
            </form>
            {dOpen && dFound && (
              <div className="h-results" onClick={onMenuLinkClick}>
                {dFound.length ? (
                  <>
                    <p className="h-results-n">{dFound.length} result{dFound.length === 1 ? '' : 's'}</p>
                    <DesktopResultList items={dFound.slice(0, 12)} onPick={() => { setDOpen(false); setDq(''); }} />
                    {dFound.length > 12 && (
                      <Link href={`/products?q=${encodeURIComponent(dq.trim())}`} prefetch={false} onClick={() => { setDOpen(false); setDq(''); }} className="h-results-more">
                        See all {dFound.length} results →
                      </Link>
                    )}
                  </>
                ) : (
                  <>
                    <p className="m-results-none h-results-none">No items found for “{dq.trim()}”. <a href={waLink(`Hi Dar Al Najah! Do you make ${dq.trim()}?`)} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a></p>
                    {dSimilar.length > 0 && (
                      <>
                        <p className="h-results-n h-results-sim">Similar products</p>
                        <DesktopResultList items={dSimilar} onPick={() => { setDOpen(false); setDq(''); }} />
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          {isStaff && (
            <Link href="/admin" prefetch={false} className="btn btn-ghost btn-sm btn-dash" aria-label="Dashboard" title="Dashboard">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" /></svg>
              <span className="btn-dash-label">Dashboard</span>
            </Link>
          )}
          <a href={pathname !== '/' ? waAbout('Hi Dar Al Najah! I have a question about printing.', pathname) : waLink('Hi Dar Al Najah! I have a question about printing.')} target="_blank" rel="noopener noreferrer" className="btn btn-ink btn-sm btn-wa" aria-label="WhatsApp">
            <WhatsAppIcon size={16} /> <span className="btn-wa-label">WhatsApp</span>
          </a>
          <button className="burger" onClick={() => setOpen(true)} aria-label="Open menu">
            <span /><span />
          </button>
        </div>
      </div>

      {/* Desktop mega menu. The wrapper's top padding bridges the gap under the
          bar so the pointer never "leaves" the menu on the way down. */}
      <div className={`mega-wrap ${active ? 'is-open' : ''}`} onMouseEnter={cancelClose} onClick={onMenuLinkClick}>
      <div className={`mega ${active ? 'is-open' : ''}`} aria-hidden={!active}>
        {active && (
          <div className="mega-inner has-list">
            <ul className="mega-list" aria-label="Services">
              {SERVICES.map((c) => (
                <li key={c.id}>
                  <Link
                    href={hrefOf(c)}
                    prefetch={false}
                    className={c.id === active.id ? 'is-active' : ''}
                    onMouseEnter={() => { setSvc(c.id); setPeek(null); }}
                    onFocus={() => { setSvc(c.id); setPeek(null); }}
                    style={{ '--c': c.color }}
                  >
                    <i className="dot" style={{ background: c.color }} />{c.name}
                  </Link>
                </li>
              ))}
            </ul>
            {shown ? (
              <div className="mega-feature is-product" key={`p-${shown.slug}`} style={{ background: active.tint }}>
                <span className="eyebrow">{active.short}</span>
                <p>{shown.name}</p>
                {shown.image ? (
                  <div className="mega-photo"><Photo src={shown.image} alt={shown.name} fill sizes="260px" /></div>
                ) : (
                  <Mock shape={shown.shape ?? active.hero} color={active.color} className="mega-mock" />
                )}
                <Link href={shown.href ?? `/products/${shown.slug}`} prefetch={false} className="btn btn-ink btn-sm">
                  View {shown.name.length > 18 ? 'product' : shown.name.toLowerCase()} <span className="btn-arrow">→</span>
                </Link>
              </div>
            ) : (
              <div className="mega-feature" key={active.id} style={{ background: active.tint }}>
                <span className="eyebrow">{active.name}</span>
                <p>{active.tagline}</p>
                {active.image ? (
                  <div className="mega-photo"><Photo src={active.image} alt={active.name} fill sizes="260px" /></div>
                ) : (
                  <Mock shape={active.hero} color={active.color} className="mega-mock" />
                )}
                <Link href={hrefOf(active)} prefetch={false} className="btn btn-ink btn-sm">
                  View all {active.short.toLowerCase()} <span className="btn-arrow">→</span>
                </Link>
              </div>
            )}
            <div className="mega-cols" key={`${active.id}-cols`}>
              {active.groups.map((g) => (
                <div key={g.name} className="mega-col">
                  <p className="mega-h">{g.name}</p>
                  <ul>
                    {g.items.slice(0, MEGA_LIMIT).map((it) => (
                      <li key={it.slug}>
                        <Link
                          href={it.href ?? `/products/${it.slug}`}
                          prefetch={false}
                          className={shown === it ? 'is-peek' : ''}
                          onMouseEnter={() => setPeek(it)}
                          onFocus={() => setPeek(it)}
                        >
                          <span className="mega-thumb" aria-hidden="true">{it.image ? <Photo src={it.image} alt="" fill sizes="28px" /> : <i className="dot" style={{ background: active.color }} />}</span>
                          {it.name}
                        </Link>
                      </li>
                    ))}
                    {g.items.length > MEGA_LIMIT && (
                      <li><Link href={hrefOf(active)} prefetch={false} className="mega-more">See all {g.items.length} →</Link></li>
                    )}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>

      {/* Mobile overlay */}
      <div className={`mobile-menu ${open ? 'is-open' : ''}`} aria-hidden={!open} onClick={onMenuLinkClick}>
        <div className="mobile-top">
          <Logo onClick={() => setOpen(false)} />
          <button className="pill" onClick={() => setOpen(false)}>Close ✕</button>
        </div>
        <form role="search" onSubmit={(e) => submitSearch(e, mq, () => setOpen(false))}>
          <label className="m-search">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <input type="search" value={mq} onChange={(e) => setMq(e.target.value)} placeholder="Search products…" aria-label="Search products" enterKeyHint="search" />
            {mq && <button type="button" className="m-search-x" onClick={() => setMq('')} aria-label="Clear search">✕</button>}
          </label>
        </form>
        {found ? (
          <div className="m-results">
            {found.length ? (
              <>
                <p className="m-results-n">{found.length} result{found.length === 1 ? '' : 's'}</p>
                <MobileTileGrid items={found} />
              </>
            ) : (
              <>
                <p className="m-results-none">No items found for “{mq.trim()}”. <a href={waLink(`Hi Dar Al Najah! Do you make ${mq.trim()}?`)} target="_blank" rel="noopener noreferrer">Ask us on WhatsApp</a></p>
                {mSimilar.length > 0 && (
                  <>
                    <p className="m-results-n">Similar products</p>
                    <MobileTileGrid items={mSimilar} />
                  </>
                )}
              </>
            )}
          </div>
        ) : (
        <div className="m-split">
          <nav className="m-rail" aria-label="Services">
            {SERVICES.map((c) => c.href ? (
              <Link key={c.id} href={c.href} className="m-rail-btn" style={{ '--c': c.color }}>
                <span>{c.name}</span><b aria-hidden="true">›</b>
              </Link>
            ) : (
              <button key={c.id} type="button" className={`m-rail-btn ${mCat?.id === c.id ? 'is-on' : ''}`} style={{ '--c': c.color }} aria-pressed={mCat?.id === c.id} onClick={() => setMobileCat(c.id)}>
                <span>{c.name}</span><b aria-hidden="true">›</b>
              </button>
            ))}
            <div className="m-rail-foot">
              {isStaff && <Link href="/admin" prefetch={false} className="m-rail-link is-dash">Dashboard ↗</Link>}
              <Link href="/products" prefetch={false} className="m-rail-link">All products</Link>
              <Link href="/contact" prefetch={false} className="m-rail-link">Contact</Link>
            </div>
          </nav>
          {open && mCat && (
            <div className="m-pane" key={mCat.id} style={{ '--c': mCat.color }}>
              <Link href={categoryHref(mCat.id)} prefetch={false} className="m-pane-title">{mCat.name} <b aria-hidden="true">▸</b></Link>
              {mCat.groups.map((g) => (
                <div key={g.name} className="m-group">
                  <h5>{g.name}</h5>
                  <div className="m-tiles">
                    {g.items.map((it) => (
                      <Link key={it.slug} href={`/products/${it.slug}`} prefetch={false} className="m-tile">
                        <span className="m-tile-img">
                          {it.image
                            ? <Photo src={it.image} alt="" fill sizes="110px" className="m-tile-photo" />
                            : <Mock shape={it.shape} color={mCat.color} />}
                        </span>
                        <span className="m-tile-name">{it.name}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </header>
  );
}
