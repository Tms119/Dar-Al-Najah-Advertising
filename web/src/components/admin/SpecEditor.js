'use client';

import { useState } from 'react';
import { classifySpec } from '@/lib/specs';
import Toggle from './Toggle';

const PRESETS = [
  { label: 'Sides', suggestions: ['Single side', 'Both sides'] },
  { label: 'Material', suggestions: ['350gsm Art Card', '400gsm Matte Card', 'Vinyl', 'Acrylic', 'Cotton'] },
  { label: 'Corners', suggestions: ['Sharp corners', 'Rounded corners'] },
  { label: 'Size', suggestions: ['A4', 'A5', 'A6', 'DL', 'Standard (9 × 5.4 cm)'] },
  { label: 'Finish', suggestions: ['Matte lamination', 'Gloss lamination', 'Soft-touch velvet', 'Spot UV', 'Gold foil'] },
  { label: 'Add-ons', suggestions: ['Die cut', 'Embossing', 'Perforation', 'Envelopes', 'Lanyard clip'] },
  { label: 'Details', suggestions: [] },
  { label: 'MOQ', suggestions: ['25 pcs', '50 pcs', '100 pcs', 'No minimum'] },
];

const MODE_META = {
  choice: { text: 'Single-select chips', cls: 'is-choice' },
  multi: { text: 'Multi-select (pick any)', cls: 'is-multi' },
  info: { text: 'Specifications text', cls: 'is-info' },
  hidden: { text: 'Hidden / incomplete', cls: 'is-muted' },
};

function moveItem(list, index, delta) {
  const next = index + delta;
  if (next < 0 || next >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}

function SpecRow({ spec, index, total, onChange, onMove, onRemove }) {
  const [draft, setDraft] = useState('');
  const [editingIdx, setEditingIdx] = useState(null);
  const [editDraft, setEditDraft] = useState('');

  const isOff = Boolean(spec.hidden);
  const mode = classifySpec(spec, { ignoreHidden: true });
  const meta = isOff
    ? { text: 'Off (hidden on site)', cls: 'is-off' }
    : MODE_META[mode];
  const preset = PRESETS.find((p) => p.label.toLowerCase() === spec.label.trim().toLowerCase());
  const suggestions = (preset?.suggestions ?? []).filter((s) => !spec.values.includes(s));

  const addValue = (raw) => {
    const val = raw.trim();
    if (!val || spec.values.includes(val)) {
      setDraft('');
      return;
    }
    onChange({ ...spec, values: [...spec.values, val] });
    setDraft('');
  };

  const commitEdit = (i) => {
    const val = editDraft.trim();
    setEditingIdx(null);
    if (!val) {
      onChange({ ...spec, values: spec.values.filter((_, k) => k !== i) });
      return;
    }
    if (spec.values.some((x, k) => k !== i && x === val)) return;
    onChange({ ...spec, values: spec.values.map((x, k) => (k === i ? val : x)) });
  };

  return (
    <div className={`a-spec-row ${isOff ? 'is-off' : ''}`}>
      <div className="a-spec-top">
        <Toggle
          checked={!isOff}
          onChange={(on) => onChange({ ...spec, hidden: !on })}
          label={`Show ${spec.label || `specification ${index + 1}`} on website`}
        />
        <input
          className="a-input a-spec-label"
          maxLength={60}
          value={spec.label}
          placeholder="Label (e.g. Material, Sides, Corners, Details)"
          onChange={(e) => onChange({ ...spec, label: e.target.value })}
          aria-label={`Specification ${index + 1} label`}
        />
        <span className={`a-spec-mode ${meta.cls}`}>{meta.text}</span>
        <div className="a-spec-actions">
          <button type="button" className="a-btn a-btn-xs" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Move specification up">↑</button>
          <button type="button" className="a-btn a-btn-xs" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Move specification down">↓</button>
          <button type="button" className="a-btn a-btn-xs a-btn-danger" onClick={onRemove} aria-label="Remove specification">✕</button>
        </div>
      </div>

      {spec.values.length > 0 && (
        <div className="a-spec-tags">
          {spec.values.map((val, i) => (
            editingIdx === i ? (
              <input
                key={i}
                className="a-input a-spec-tag-edit"
                maxLength={120}
                autoFocus
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onBlur={() => commitEdit(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); commitEdit(i); }
                  if (e.key === 'Escape') setEditingIdx(null);
                }}
              />
            ) : (
              <span key={`${val}-${i}`} className="a-spec-tag">
                <button
                  type="button"
                  className="a-spec-tag-txt"
                  title="Click to edit text"
                  onClick={() => { setEditingIdx(i); setEditDraft(val); }}
                >
                  {val}
                </button>
                <button
                  type="button"
                  className="a-spec-tag-x"
                  onClick={() => onChange({ ...spec, values: spec.values.filter((_, k) => k !== i) })}
                  aria-label={`Remove ${val}`}
                >
                  ✕
                </button>
              </span>
            )
          ))}
        </div>
      )}

      <div className="a-value a-spec-add">
        <input
          className="a-input"
          maxLength={120}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => { if (draft.trim()) addValue(draft); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addValue(draft); } }}
          placeholder="Type option or specification text, then press Enter…"
          aria-label={`Add value for ${spec.label || `specification ${index + 1}`}`}
        />
        <button type="button" className="a-btn a-btn-sm" onClick={() => addValue(draft)}>+ Add</button>
      </div>

      {suggestions.length > 0 && (
        <div className="a-spec-suggest">
          <span className="a-muted a-small">Quick add:</span>
          {suggestions.map((s) => (
            <button key={s} type="button" className="a-btn a-btn-xs" onClick={() => addValue(s)}>+ {s}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SpecEditor({
  specs,
  onSpecsChange,
  features,
  onFeaturesChange,
  variants = [],
  onVariantChange,
}) {
  const [scope, setScope] = useState(-1); // -1 = product-wide, >=0 = variant index
  const [featureDraft, setFeatureDraft] = useState('');

  const activeVariant = scope >= 0 && variants[scope] ? variants[scope] : null;
  const activeSpecs = activeVariant ? activeVariant.specs : specs;
  const activeFeatures = activeVariant ? activeVariant.features : features;

  const setActiveSpecs = (next) => {
    if (activeVariant && onVariantChange) {
      onVariantChange(scope, { specs: next, features: activeFeatures });
    } else {
      onSpecsChange(next);
    }
  };

  const setActiveFeatures = (next) => {
    if (activeVariant && onVariantChange) {
      onVariantChange(scope, { specs: activeSpecs, features: next });
    } else {
      onFeaturesChange(next);
    }
  };

  const addSpecRow = (label = '') => {
    const existing = label && activeSpecs.some((s) => s.label.trim().toLowerCase() === label.toLowerCase());
    if (existing) return;
    setActiveSpecs([...activeSpecs, { label, values: [] }]);
  };

  const setAllVisible = (visible) => {
    setActiveSpecs(activeSpecs.map((s) => ({ ...s, hidden: !visible })));
  };

  const addFeature = (raw) => {
    const val = raw.trim();
    if (!val || activeFeatures.includes(val)) {
      setFeatureDraft('');
      return;
    }
    setActiveFeatures([...activeFeatures, val]);
    setFeatureDraft('');
  };

  const allHidden = activeSpecs.length > 0 && activeSpecs.every((s) => s.hidden);

  return (
    <section className="a-card">
      <div className="a-card-head">
        <h2>Specifications &amp; Options</h2>
        {activeSpecs.length > 0 && (
          <div className="a-spec-bulk">
            <button
              type="button"
              className="a-btn a-btn-xs"
              onClick={() => setAllVisible(allHidden)}
            >
              {allHidden ? 'Turn all on' : 'Turn all off'}
            </button>
          </div>
        )}
      </div>

      {variants.length > 0 && onVariantChange && (
        <div className="a-tabs a-spec-tabs" role="tablist" aria-label="Specification scope">
          <button
            type="button"
            role="tab"
            aria-selected={scope === -1}
            className={`a-tab ${scope === -1 ? 'is-active' : ''}`}
            onClick={() => setScope(-1)}
          >
            Product-wide ({specs.length})
          </button>
          {variants.map((v, i) => (
            <button
              key={`${v.name}-${i}`}
              type="button"
              role="tab"
              aria-selected={scope === i}
              className={`a-tab ${scope === i ? 'is-active' : ''}`}
              onClick={() => setScope(i)}
            >
              {v.name} ({v.specs.length})
            </button>
          ))}
        </div>
      )}

      <p className="a-muted a-small">
        Switch any row on or off, click any tag to edit its text, or add 1 value for plain <b>Specifications</b> text
        vs. 2+ values for customer option chips (<b>Sides</b>, <b>Material</b>, <b>Corners</b>, <b>Add-ons</b>).
      </p>

      <div className="a-spec-presets" aria-label="Quick add presets">
        {PRESETS.map((p) => {
          const used = activeSpecs.some((s) => s.label.trim().toLowerCase() === p.label.toLowerCase());
          return (
            <button
              key={p.label}
              type="button"
              className="a-btn a-btn-xs"
              disabled={used}
              onClick={() => addSpecRow(p.label)}
            >
              + {p.label}
            </button>
          );
        })}
        <button type="button" className="a-btn a-btn-xs" onClick={() => addSpecRow('')}>+ Custom row</button>
      </div>

      <div className="a-spec-list">
        {activeSpecs.length === 0 && (
          <p className="a-muted a-small">No specifications in this view yet. Click a preset above or &ldquo;+ Custom row&rdquo; to add one.</p>
        )}
        {activeSpecs.map((spec, i) => (
          <SpecRow
            key={`${scope}-${i}`}
            spec={spec}
            index={i}
            total={activeSpecs.length}
            onChange={(next) => setActiveSpecs(activeSpecs.map((s, k) => (k === i ? next : s)))}
            onMove={(delta) => setActiveSpecs(moveItem(activeSpecs, i, delta))}
            onRemove={() => setActiveSpecs(activeSpecs.filter((_, k) => k !== i))}
          />
        ))}
      </div>

      <div className="a-features-box">
        <span className="a-field-label">Highlights / Features (optional)</span>
        {activeFeatures.length > 0 && (
          <div className="a-spec-tags">
            {activeFeatures.map((feat, i) => (
              <span key={`${feat}-${i}`} className="a-spec-tag">
                <span>{feat}</span>
                <button
                  type="button"
                  className="a-spec-tag-x"
                  onClick={() => setActiveFeatures(activeFeatures.filter((_, k) => k !== i))}
                  aria-label={`Remove ${feat}`}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="a-value a-spec-add">
          <input
            className="a-input"
            maxLength={120}
            value={featureDraft}
            onChange={(e) => setFeatureDraft(e.target.value)}
            onBlur={() => { if (featureDraft.trim()) addFeature(featureDraft); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFeature(featureDraft); } }}
            placeholder="e.g. Same-day print available in Dubai (press Enter)"
            aria-label="Add product highlight"
          />
          <button type="button" className="a-btn a-btn-sm" onClick={() => addFeature(featureDraft)}>+ Add</button>
        </div>
      </div>
    </section>
  );
}
