'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import ScrollRow from '@/components/ScrollRow';
import { WhatsAppIcon } from '@/components/icons';
import { waAbout } from '@/data/site';

/* Every type of a product (velvet, foil, kraft…) as a big photo gallery, the
   way the Exhibitions page shows its stands. Tap one to see it full size,
   then pick it (fills in the order panel above) or ask about it on WhatsApp. */

function Viewer({ p, list, index, onClose, onMove, onChoose }) {
  const [x, i] = list[index];
  const closeRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onMove(1);
      if (e.key === 'ArrowLeft') onMove(-1);
    };
    const prev = document.activeElement;
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [onClose, onMove]);

  return (
    <div className="ex-lightbox ts-viewer" role="dialog" aria-modal="true" aria-label={x.name} onClick={onClose}>
      <figure className="ex-lb-figure" onClick={(e) => e.stopPropagation()}>
        <div className="ex-lb-frame" style={{ aspectRatio: '4 / 3', '--ar': 4 / 3 }}>
          {x.image
            ? <Photo key={x.image} src={x.image} alt={`${p.name}: ${x.name}`} fill eager sizes="(max-width: 980px) 100vw, 80vw" className="ex-lb-img" />
            : <Mock shape={p.shape} color={p.color} />}
        </div>
        <figcaption>
          <strong>{x.name}</strong>
          <span>{[x.group, `${index + 1} of ${list.length}`].filter(Boolean).join(' · ')}</span>
          {x.desc && <p className="ts-desc">{x.desc}</p>}
          <div className="ts-actions">
            <button type="button" className="btn ts-choose" onClick={() => onChoose(i)}>Choose this type</button>
            <a className="btn btn-wa ex-lb-ask" href={waAbout(`Hi Dar Al Najah! I'd like a quote for ${p.name}: ${x.name}.`, `/products/${p.id}`)} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon size={16} /> Ask about this
            </a>
          </div>
        </figcaption>
      </figure>
      <button ref={closeRef} className="ex-lb-btn ex-lb-close" onClick={onClose} aria-label="Close">✕</button>
      {list.length > 1 && (
        <>
          <button className="ex-lb-btn ex-lb-prev" onClick={(e) => { e.stopPropagation(); onMove(-1); }} aria-label="Previous type">←</button>
          <button className="ex-lb-btn ex-lb-next" onClick={(e) => { e.stopPropagation(); onMove(1); }} aria-label="Next type">→</button>
        </>
      )}
    </div>
  );
}

export default function TypeShowcase({ p, vi, onChoose }) {
  const [group, setGroup] = useState('all');
  const [open, setOpen] = useState(null); // index into `list`
  const groups = [...new Set(p.variants.map((x) => x.group).filter(Boolean))];
  const list = useMemo(
    () => p.variants.map((x, i) => [x, i]).filter(([x]) => group === 'all' || x.group === group),
    [p.variants, group],
  );
  const close = useCallback(() => setOpen(null), []);
  const move = useCallback((d) => setOpen((k) => (k === null ? k : (k + d + list.length) % list.length)), [list.length]);
  const choose = (i) => {
    setOpen(null);
    onChoose(i);
    document.getElementById('order')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (p.variants.length < 2) return null;

  return (
    <section className="ts" id="types" style={{ '--c': p.color, '--t': p.tint }}>
      <div className="section-head" data-reveal>
        <span className="eyebrow">Our range</span>
        <h2 className="display sm">{p.variants.length} types of {p.name}</h2>
      </div>

      {groups.length > 1 && (
        <ScrollRow className="group-chips ts-chips">
          <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All types</button>
          {groups.map((g) => (
            <button key={g} className={`chip ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g}</button>
          ))}
        </ScrollRow>
      )}

      <div className="ex-gallery ts-gallery" key={group}>
        {list.map(([x, i], k) => (
          <button key={x.name} type="button" className={`ex-item ${i === vi ? 'is-on' : ''}`} onClick={() => setOpen(k)}>
            <span className="ex-media">
              {x.image
                ? <Photo src={x.image} alt={`${p.name}: ${x.name}`} fill sizes="(max-width: 640px) 50vw, (max-width: 1180px) 50vw, 33vw" className="ex-img" />
                : <Mock shape={p.shape} color={p.color} />}
              {i === vi && <span className="ts-picked">Your choice</span>}
              <span className="p-cta">View <b>↗</b></span>
            </span>
            <span className="ex-cap">
              <strong>{x.name}</strong>
              {x.group && <span>{x.group}</span>}
            </span>
          </button>
        ))}
      </div>

      {open !== null && list[open] && <Viewer p={p} list={list} index={open} onClose={close} onMove={move} onChoose={choose} />}
    </section>
  );
}
