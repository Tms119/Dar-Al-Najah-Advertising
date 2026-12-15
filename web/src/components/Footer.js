'use client';

import Image from 'next/image';
import Link from 'next/link';
import { COMPANY, MAP_EMBED, SOCIALS, categoryHref, mapsLink, telHref, waLink } from '@/data/site';
import { useCatalog } from './CatalogProvider';
import { AmexLogo, DarAlNajahWordmark, DeliveryVanIcon, MastercardLogo, SOCIAL_ICONS, VisaLogo } from './icons';


export default function Footer() {
  const { categories } = useCatalog();

  return (
    <footer className="site-footer">
      <div className="container">
        {/* CTA band */}
        <div className="f-cta">
          <div className="f-cta-text" data-reveal>
            <span className="eyebrow">Ready when you are</span>
            <Link href="/contact" className="footer-big">
              <span>Let&apos;s print</span>
              <span>something <em>great</em></span>
            </Link>
          </div>
          <div className="f-quick" data-reveal style={{ '--d': '120ms' }}>
            <a href={waLink('Hi Dar Al Najah! I need a quote.')} target="_blank" rel="noopener noreferrer" className="f-quick-btn is-wa">
              <small>WhatsApp</small><b>Chat with us</b><span aria-hidden="true">↗</span>
            </a>
            <a href={telHref} className="f-quick-btn">
              <small>Call</small><b>{COMPANY.phone}</b><span aria-hidden="true">↗</span>
            </a>
            <Link href="/products" className="f-quick-btn is-accent">
              <small>Catalogue</small><b>Browse products</b><span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {/* Link grid */}
        <div className="f-grid">
          <div className="f-about">
            <Link href="/" className="f-logo" aria-label="Dar Al Najah Advertising, home">
              <Image src="/brand/logo-1200.webp" alt="Dar Al Najah Advertising. All Kinds of Printing Solution" width={1200} height={602} sizes="300px" />
            </Link>
            <p className="f-about-text">
              Printing, embroidery, gifts, stickers and woven labels in Dubai. Everything is designed, printed and finished in our own studio.
            </p>
            <figure className="f-map">
              <iframe
                src={MAP_EMBED}
                title="Dar Al Najah Advertising on Google Maps"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
              <figcaption>
                <span>{COMPANY.address}</span>
                <a href={mapsLink} target="_blank" rel="noopener noreferrer">Directions ↗</a>
              </figcaption>
            </figure>
            <p className="f-hours">{COMPANY.hours}</p>
            <p className="f-hours">WhatsApp: <a href={waLink('Hi Dar Al Najah! I have a question.')} target="_blank" rel="noopener noreferrer">{COMPANY.phone}</a></p>
            <div className="socials">
              {SOCIALS.map((s) => {
                const Icon = SOCIAL_ICONS[s.name];
                return (
                  <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer" className="pill social-pill">
                    {Icon && <Icon size={16} />}{s.name}
                  </a>
                );
              })}
            </div>
          </div>

          <nav className="f-cols" aria-label="Footer">
            {categories.map((c) => (
              <div key={c.id} className="footer-col">
                <h3><i className="dot" style={{ background: c.color }} />{c.short}</h3>
                <ul>
                  {c.groups.flatMap((g) => g.items).slice(0, 6).map((it) => (
                    <li key={it.slug}><Link href={`/products/${it.slug}`} prefetch={false}>{it.name}</Link></li>
                  ))}
                  <li><Link href={categoryHref(c.id)} prefetch={false} className="more">All {c.count} →</Link></li>
                </ul>
              </div>
            ))}
            <div className="footer-col">
              <h3>Company</h3>
              <ul>
                <li><Link href="/">Home</Link></li>
                <li><Link href="/products" prefetch={false}>All products</Link></li>
                <li><Link href="/exhibitions">Exhibitions</Link></li>
                <li><Link href="/contact">Contact</Link></li>
                <li><a href={waLink('Hi! I have a question.')} target="_blank" rel="noopener noreferrer">WhatsApp support</a></li>
              </ul>
            </div>
            <div className="footer-col f-payments">
              <h3>Accepted Payments</h3>
              <ul className="f-pay-list">
                <li>Online Payment</li>
                <li>Bank Transfer</li>
                <li>Bank Cheques</li>
              </ul>
              <div className="f-pay-logos" role="img" aria-label="Visa, Mastercard, and American Express">
                <VisaLogo />
                <MastercardLogo />
                <AmexLogo />
              </div>
              <div className="f-delivery" role="note" aria-label="Delivery Available Across UAE. Conditions apply.">
                <div className="f-delivery-top">
                  <DeliveryVanIcon className="f-delivery-icon" />
                  <div className="f-delivery-copy">
                    <b>Delivery Available</b>
                    <span>Across <em>UAE</em></span>
                  </div>
                </div>
                <small>*Conditions apply</small>
              </div>
            </div>
          </nav>
        </div>
      </div>

      {/* Giant wordmark */}
      <div className="f-mark" aria-hidden="true">
        <span className="f-mark-word">
          <DarAlNajahWordmark className="f-mark-svg f-mark-base" />
          <DarAlNajahWordmark className="f-mark-svg f-mark-fill" />
        </span>
        <i style={{ background: 'var(--cyan)' }} /><i style={{ background: 'var(--pink)' }} /><i style={{ background: 'var(--yellow)' }} />
      </div>

      <div className="container">
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} {COMPANY.full}. All rights reserved.</span>
          <span>Printed with care in Dubai</span>
          <button type="button" className="f-top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
