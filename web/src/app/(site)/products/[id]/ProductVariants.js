'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import { WhatsAppIcon } from '@/components/icons';
import { waAbout } from '@/data/site';

/* The versions of a product (e.g. velvet, foil, kraft business cards), laid
   out like the Exhibitions gallery: chips to filter, a photo grid, and a
   viewer with the version's description, specs and a WhatsApp button. */

/** "Material: 400gsm art card" style one-liner for the card caption. */
function summary(v) {
  const s = v.specs.find((x) => /material|paper|size|fabric|stock/i.test(x.label)) ?? v.specs[0];
  return s ? `${s.label}: ${s.values.slice(0, 2).join(', ')}${s.values.length > 2 ? '…' : ''}` : '';
}

export function SpecList({ specs, className = '' }) {
  if (!specs.length) return null;
  return (
    <dl className={`spec-list ${className}`}>
      {specs.map((s) => (
        <div key={s.label} className="spec-row">
          <dt>{s.label}</dt>
          <dd>
            {s.values.length > 1
              ? <ul className="spec-vals">{s.values.map((x) => <li key={x}>{x}</li>)}</ul>
              : s.values[0]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Viewer({ p, list, index, onClose, onMove }) {
  const v = list[index];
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
    <div className="ex-lightbox pv-viewer" role="dialog" aria-modal="true" aria-label={v.name} onClick={onClose}>
      <div className="pv-card" onClick={(e) => e.stopPropagation()} style={{ '--c': p.color, '--t': p.tint }}>
        <div className="pv-card-media">
          {v.image
            ? <Photo key={v.image} src={v.image} alt={v.name} fill eager sizes="(max-width: 860px) 100vw, 50vw" className="ex-img" />
            : <Mock shape={p.shape} color={p.color} className="pv-mock" title={v.name} />}
        </div>
        <div className="pv-card-body">
          <span className="pv-kicker">{v.group || p.name} · {index + 1} of {list.length}</span>
          <h3 className="display sm">{v.name}</h3>
          {v.desc && <p className="pv-desc">{v.desc}</p>}
          <SpecList specs={v.specs} />
          {v.features.length > 0 && (
            <ul className="pv-features">{v.features.map((f) => <li key={f}>{f}</li>)}</ul>
          )}
          <a className="btn btn-ink btn-wa pv-ask" href={waAbout(`Hi Dar Al Najah! I'd like a quote for ${v.name} (${p.name}).`, `/products/${p.id}`)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={17} /> Ask about this one
          </a>
        </div>
      </div>
      <button ref={closeRef} className="ex-lb-btn ex-lb-close" onClick={onClose} aria-label="Close">✕</button>
      {list.length > 1 && (
        <>
          <button className="ex-lb-btn ex-lb-prev" onClick={(e) => { e.stopPropagation(); onMove(-1); }} aria-label="Previous option">←</button>
          <button className="ex-lb-btn ex-lb-next" onClick={(e) => { e.stopPropagation(); onMove(1); }} aria-label="Next option">→</button>
        </>
      )}
    </div>
  );
}

export default function ProductVariants({ p }) {
  const [group, setGroup] = useState('all');
  const [open, setOpen] = useState(null);
  const groups = useMemo(() => [...new Set(p.variants.map((v) => v.group).filter(Boolean))], [p.variants]);
  const shown = useMemo(() => p.variants.filter((v) => group === 'all' || v.group === group), [p.variants, group]);
  const close = useCallback(() => setOpen(null), []);
  const move = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + shown.length) % shown.length)), [shown.length]);

  if (!p.variants.length) return null;
  return (
    <section className="pv" id="options" style={{ '--c': p.color, '--t': p.tint }}>
      <div className="section-head split">
        <div>
          <span className="eyebrow">Options</span>
          <h2 className="display sm">Types of {p.name.toLowerCase()}</h2>
        </div>
        <p className="muted pv-count">{p.variants.length} option{p.variants.length === 1 ? '' : 's'}. Tap one for its sizes, materials and finishes.</p>
      </div>

      {groups.length > 1 && (
        <div className="group-chips">
          <button className={`chip ${group === 'all' ? 'is-active' : ''}`} onClick={() => setGroup('all')}>All options</button>
          {groups.map((g) => (
            <button key={g} className={`chip ${group === g ? 'is-active' : ''}`} onClick={() => setGroup(g)}>{g}</button>
          ))}
        </div>
      )}

      <div className="ex-gallery pv-grid" key={group}>
        {shown.map((v, i) => (
          <button key={v.name} className="ex-item" onClick={() => setOpen(i)}>
            <span className="ex-media">
              {v.image
                ? <Photo src={v.image} alt={v.name} fill eager={i < 3} sizes="(max-width: 640px) 100vw, (max-width: 1180px) 50vw, 33vw" className="ex-img" />
                : <Mock shape={p.shape} color={p.color} className="pv-mock" />}
              <span className="p-cta">Details <b>↗</b></span>
            </span>
            <span className="ex-cap">
              <strong>{v.name}</strong>
              {v.desc && <span className="pv-cap-desc">{v.desc}</span>}
              {summary(v) && <span className="pv-cap-spec">{summary(v)}</span>}
            </span>
          </button>
        ))}
      </div>

      {open !== null && shown[open] && <Viewer p={p} list={shown} index={open} onClose={close} onMove={move} />}
    </section>
  );
}
