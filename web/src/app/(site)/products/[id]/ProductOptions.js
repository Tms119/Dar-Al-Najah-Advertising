'use client';

import { useState } from 'react';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import { WhatsAppIcon } from '@/components/icons';
import { waAbout } from '@/data/site';

/* The order panel on a product page: the picked type (chosen in the type
   gallery below, TypeShowcase.js), then its size, material and finish. The picks go into the WhatsApp
   message so we can quote straight away. No quantity: we ask in the chat. */

const QTY = /quantit|qty/i; // never shown: quantity is agreed on WhatsApp
const INFO = /specification|details|usage|purpose|duration|artwork|moq|minimum|lifespan|resistance/i; // facts, not choices
const MULTI = /add-?on|extra|accessor/i; // several can be picked at once
const VALUES_SHOWN = 10;

/** Choices (2+ values) and fixed facts for the picked type, type specs first. */
export function optionsFor(p, v) {
  const seen = new Set();
  const all = [];
  for (const s of [...(v?.specs ?? []), ...p.specs]) {
    if (seen.has(s.label) || QTY.test(s.label) || !s.values.length) continue;
    seen.add(s.label);
    all.push(s);
  }
  const choices = all.filter((s) => s.values.length > 1 && !INFO.test(s.label));
  return { choices, facts: all.filter((s) => !choices.includes(s)) };
}

export function SpecList({ specs }) {
  if (!specs.length) return null;
  return (
    <dl className="spec-list">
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

function Choice({ spec, value, onPick }) {
  const [all, setAll] = useState(false);
  const multi = MULTI.test(spec.label);
  const on = (x) => (multi ? (value ?? []).includes(x) : value === x);
  const toggle = (x) => {
    if (multi) {
      const cur = value ?? [];
      onPick(cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]);
    } else onPick(value === x ? undefined : x);
  };
  const vals = all ? spec.values : spec.values.slice(0, VALUES_SHOWN);
  const picked = multi ? (value ?? []).join(', ') : value;

  return (
    <div className="po-block">
      <div className="po-head">
        <span>{spec.label}{multi && <small> (pick any)</small>}</span>
        {picked && <b>{picked}</b>}
      </div>
      <div className="po-chips" role="group" aria-label={spec.label}>
        {vals.map((x) => (
          <button key={x} type="button" className={`po-chip ${on(x) ? 'is-on' : ''}`} aria-pressed={on(x)} onClick={() => toggle(x)}>
            {x}
          </button>
        ))}
        {spec.values.length > VALUES_SHOWN && (
          <button type="button" className="po-more" onClick={() => setAll(!all)}>
            {all ? 'Show less' : `+${spec.values.length - VALUES_SHOWN} more`}
          </button>
        )}
      </div>
    </div>
  );
}

export default function ProductOptions({ p, vi, picks, onPick }) {
  const v = p.variants[vi] ?? null;
  const { choices, facts } = optionsFor(p, v);
  const features = [...(v?.features ?? []), ...p.features.filter((f) => !v?.features.includes(f))];

  // what the customer picked, for the summary line and the WhatsApp message
  const chosen = choices
    .map((s) => [s.label, Array.isArray(picks[s.label]) ? picks[s.label].join(', ') : picks[s.label]])
    .filter(([, x]) => x);
  const message = [
    `Hi Dar Al Najah! I'd like a quote for ${p.name}${v ? `: ${v.name}` : ''}.`,
    ...chosen.map(([l, x]) => `${l}: ${x}`),
  ].join('\n');

  return (
    <div className="po" id="order" style={{ '--c': p.color, '--t': p.tint }}>
      {p.rangeCount > 0 && (
        <div className="po-block">
          <div className="po-head"><span>Type</span><small>{p.rangeCount} to choose from</small></div>
          <a className="po-pick" href="#types">
            <span className="po-pick-name"><b>Pick a type of {p.name}</b><small>Each has its own sizes, materials and finishes</small></span>
            <span className="po-pick-go">See all types <span aria-hidden="true">↓</span></span>
          </a>
        </div>
      )}

      {v && (
        <div className="po-block">
          <div className="po-head"><span>Type</span>{p.variants.length > 1 && <small>{p.variants.length} to choose from</small>}</div>
          <a className="po-pick" href="#types">
            <span className="po-type-img">
              {v.image
                ? <Photo src={v.image} alt="" fill sizes="64px" className="po-type-photo" />
                : <Mock shape={p.shape} color={p.color} />}
            </span>
            <span className="po-pick-name"><b>{v.name}</b>{v.group && <small>{v.group}</small>}</span>
            {p.variants.length > 1 && <span className="po-pick-go">See all types <span aria-hidden="true">↓</span></span>}
          </a>
          {v.desc && <p className="po-desc">{v.desc}</p>}
        </div>
      )}

      {choices.map((s) => (
        <Choice key={`${vi}-${s.label}`} spec={s} value={picks[s.label]} onPick={(x) => onPick(s.label, x)} />
      ))}

      {(facts.length > 0 || features.length > 0) && (
        <div className="pdp-specs">
          <h2>Specifications</h2>
          <SpecList specs={facts} />
          {features.length > 0 && <ul className="pv-features">{features.map((f) => <li key={f}>{f}</li>)}</ul>}
        </div>
      )}

      <div className="pdp-ask">
        {chosen.length > 0 || v ? (
          <p className="po-summary">
            <span>Your choice</span>
            {[v?.name, ...chosen.map(([, x]) => x)].filter(Boolean).join(' · ')}
          </p>
        ) : (
          <p>Tell us your size, material and deadline. We reply fast with options and a quote.</p>
        )}
        <a className="btn btn-ink btn-wa" href={waAbout(message, `/products/${p.id}`)} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon size={18} /> {chosen.length || v ? 'Send my choice on WhatsApp' : 'Ask on WhatsApp'}
        </a>
      </div>
    </div>
  );
}
