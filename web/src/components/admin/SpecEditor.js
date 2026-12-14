'use client';

import { useState } from 'react';
import { classifySpec } from '@/lib/specs';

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

  const mode = classifySpec(spec);
  const meta = MODE_META[mode];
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
    <div className="a-spec-row">
      <div className="a-spec-top">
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
                  title="Click to edit"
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

export default function SpecEditor({ specs, onSpecsChange, features, onFeaturesChange }) {
  const [featureDraft, setFeatureDraft] = useState('');

  const addSpecRow = (label = '') => {
    const existing = label && specs.some((s) => s.label.trim().toLowerCase() === label.toLowerCase());
    if (existing) return;
    onSpecsChange([...specs, { label, values: [] }]);
  };

  const addFeature = (raw) => {
    const val = raw.trim();
    if (!val || features.includes(val)) {
      setFeatureDraft('');
      return;
    }
    onFeaturesChange([...features, val]);
    setFeatureDraft('');
  };

  return (
    <section className="a-card">
      <h2>Specifications &amp; Options</h2>
      <p className="a-muted a-small">
        Add text specifications (1 value or labels like <b>Details</b> / <b>MOQ</b>) or selectable customer options
        (2+ values for single-select chips like <b>Sides</b>, <b>Material</b>, <b>Corners</b>, or <b>Add-ons</b> for multi-pick).
      </p>

      <div className="a-spec-presets" aria-label="Quick add presets">
        {PRESETS.map((p) => {
          const used = specs.some((s) => s.label.trim().toLowerCase() === p.label.toLowerCase());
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
        {specs.length === 0 && (
          <p className="a-muted a-small">No specifications yet. Click a preset above or &ldquo;+ Custom row&rdquo; to add one.</p>
        )}
        {specs.map((spec, i) => (
          <SpecRow
            key={i}
            spec={spec}
            index={i}
            total={specs.length}
            onChange={(next) => onSpecsChange(specs.map((s, k) => (k === i ? next : s)))}
            onMove={(delta) => onSpecsChange(moveItem(specs, i, delta))}
            onRemove={() => onSpecsChange(specs.filter((_, k) => k !== i))}
          />
        ))}
      </div>

      <div className="a-features-box">
        <span className="a-field-label">Highlights / Features (optional)</span>
        {features.length > 0 && (
          <div className="a-spec-tags">
            {features.map((feat, i) => (
              <span key={`${feat}-${i}`} className="a-spec-tag">
                <span>{feat}</span>
                <button
                  type="button"
                  className="a-spec-tag-x"
                  onClick={() => onFeaturesChange(features.filter((_, k) => k !== i))}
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
