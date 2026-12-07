'use client';

import { useState } from 'react';
import Photo from '@/components/Photo';
import Mock from '@/components/Mock';
import ScrollRow from '@/components/ScrollRow';
import { WhatsAppIcon } from '@/components/icons';
import { waAbout } from '@/data/site';

/* The order panel on a product page: pick a type (velvet, foil, kraft…),
   then its size, material and finish. The picks go into the WhatsApp
   message so we can quote straight away. No quantity: we ask in the chat. */

const QTY = /quantit|qty/i; // never shown: quantity is agreed on WhatsApp
const INFO = /specification|details|usage|purpose|duration|artwork|moq|minimum|lifespan|resistance/i; // facts, not choices
const MULTI = /add-?on|extra|accessor/i; // several can be picked at once
const TYPES_SHOWN = 8;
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

export default function ProductOptions({ p, vi, onType, picks, onPick }) {
  const [group, setGroup] = useState('all');
  const [allTypes, setAllTypes] = useState(false);
  const v = p.variants[vi] ?? null;
  const { choices, facts } = optionsFor(p, v);
  const groups = [...new Set(p.variants.map((x) => x.group).filter(Boolean))];
  const inGroup = p.variants.map((x, i) => [x, i]).filter(([x]) => group === 'all' || x.group === group);
  const types = allTypes ? inGroup : inGroup.slice(0, TYPES_SHOWN);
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
    <div className="po" style={{ '--c': p.color, '--t': p.tint }}>
      {v && (
        <div className="po-block">
          <div className="po-head"><span>Type</span><b>{v.name}</b></div>
          {groups.length > 1 && (
            <ScrollRow className="po-tabs">
              {['all', ...groups].map((g) => (
                <button key={g} type="button" className={group === g ? 'is-on' : ''} onClick={() => { setGroup(g); setAllTypes(false); }}>
                  {g === 'all' ? 'All' : g}
                </button>
              ))}
            </ScrollRow>
          )}
          <div className="po-types">
            {types.map(([x, i]) => (
              <button key={x.name} type="button" className={`po-type ${i === vi ? 'is-on' : ''}`} aria-pressed={i === vi} onClick={() => onType(i)}>
                <span className="po-type-img">
                  {x.image
                    ? <Photo src={x.image} alt="" fill sizes="120px" className="po-type-photo" />
                    : <Mock shape={p.shape} color={p.color} />}
                </span>
                <span className="po-type-name">{x.name}</span>
              </button>
            ))}
          </div>
          {inGroup.length > TYPES_SHOWN && (
            <button type="button" className="po-more" onClick={() => setAllTypes(!allTypes)}>
              {allTypes ? 'Show fewer types' : `Show all ${inGroup.length} types`}
            </button>
          )}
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
