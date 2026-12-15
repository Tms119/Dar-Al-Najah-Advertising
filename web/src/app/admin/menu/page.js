'use client';

import { useCallback, useEffect, useState } from 'react';
import Mock, { SHAPES } from '@/components/Mock';
import Toggle from '@/components/admin/Toggle';
import { adminFetch } from '@/lib/adminClient';
import { errorMessage as errText } from '@/lib/errors';
import { slugify } from '@/lib/slugify';
import { checkImageFile, uploadToMedia } from '@/lib/upload';

/** The editable fields of a category, as saveCategory expects them. */
const catFields = (c) => ({ id: c._id, slug: c.slug, name: c.name, shortName: c.shortName, tagline: c.tagline, color: c.color, tint: c.tint, heroShape: c.heroShape, imageId: c.imageId ?? null, isActive: c.isActive });

const blankCat = { id: null, slug: '', name: '', shortName: '', tagline: '', color: '#2B3BFF', tint: '#E6E8FF', heroShape: 'card', imageId: null, imageUrl: null, isActive: true };

export default function AdminMenu() {
  const [structure, setStructure] = useState(undefined);
  const [editing, setEditing] = useState(null); // category form state
  const [openGroup, setOpenGroup] = useState(null);
  const [error, setError] = useState(null);

  const reload = useCallback(() => {
    adminFetch('structure').then(setStructure).catch((e) => setError(errText(e)));
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const run = async (fn) => {
    setError(null);
    try { await fn(); reload(); } catch (e) { setError(errText(e)); }
  };

  if (structure === undefined) return <p className="a-muted">Loading…</p>;

  return (
    <>
      <header className="a-head">
        <div>
          <h1>Menu & categories</h1>
          <p className="a-muted">The website menu is built from these. Empty groups and hidden categories never appear.</p>
        </div>
        <button className="a-btn a-btn-primary" onClick={() => setEditing({ ...blankCat })}>+ New category</button>
      </header>
      {error && <p className="a-error" role="alert">{error}</p>}

      {editing && (
        <CategoryForm
          value={editing}
          onCancel={() => setEditing(null)}
          onSave={({ imageUrl, ...v }) => run(async () => { await adminFetch('categories', { method: 'POST', body: v }); setEditing(null); })}
        />
      )}

      {structure.map((c, ci) => (
        <section key={c._id} className={`a-card a-cat ${c.isActive ? '' : 'is-off'}`}>
          <div className="a-cat-head">
            <span className="a-cat-swatch" style={{ background: c.tint }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.imageUrl ? <img src={c.imageUrl} alt="" /> : <Mock shape={c.heroShape} color={c.color} />}
            </span>
            <div className="a-cat-title">
              <h2>{c.name}</h2>
              <span className="a-muted a-small">/{c.slug} · {c.groups.reduce((a, g) => a + g.productCount, 0)} placements</span>
            </div>
            <div className="a-actions">
              <div className="a-inline a-small"><Toggle checked={c.isActive} onChange={(v) => run(() => adminFetch('categories', { method: 'POST', body: { ...catFields(c), isActive: v } }))} label={`Show ${c.name}`} /> Live</div>
              <button className="a-btn a-btn-sm a-btn-ghost" disabled={ci === 0} onClick={() => run(() => adminFetch(`categories/${c._id}/move`, { method: 'POST', body: { direction: 'up' } }))} aria-label="Move up">↑</button>
              <button className="a-btn a-btn-sm a-btn-ghost" disabled={ci === structure.length - 1} onClick={() => run(() => adminFetch(`categories/${c._id}/move`, { method: 'POST', body: { direction: 'down' } }))} aria-label="Move down">↓</button>
              <button className="a-btn a-btn-sm" onClick={() => setEditing({ ...catFields(c), imageUrl: c.imageUrl })}>Edit</button>
              <button className="a-btn a-btn-sm a-btn-danger" onClick={() => window.confirm(`Delete category "${c.name}"?`) && run(() => adminFetch(`categories/${c._id}`, { method: 'DELETE' }))} aria-label="Delete category">✕</button>
            </div>
          </div>

          <ul className="a-groups">
            {c.groups.map((g, gi) => (
              <li key={g._id}>
                <div className="a-group-row">
                  <button className="a-group-name" onClick={() => setOpenGroup(openGroup === g._id ? null : g._id)}>
                    <span className={`a-caret ${openGroup === g._id ? 'is-open' : ''}`}>▸</span>{g.name} <span className="a-muted a-small">({g.productCount})</span>
                  </button>
                  <div className="a-actions">
                    <button className="a-btn a-btn-sm a-btn-ghost" disabled={gi === 0} onClick={() => run(() => adminFetch(`groups/${g._id}/move`, { method: 'POST', body: { direction: 'up' } }))} aria-label="Move up">↑</button>
                    <button className="a-btn a-btn-sm a-btn-ghost" disabled={gi === c.groups.length - 1} onClick={() => run(() => adminFetch(`groups/${g._id}/move`, { method: 'POST', body: { direction: 'down' } }))} aria-label="Move down">↓</button>
                    <button className="a-btn a-btn-sm" onClick={() => { const name = window.prompt('Group name', g.name); if (name) run(() => adminFetch('groups', { method: 'POST', body: { id: g._id, categoryId: c._id, name } })); }}>Rename</button>
                    <button className="a-btn a-btn-sm a-btn-danger" onClick={() => window.confirm(`Delete group "${g.name}"?`) && run(() => adminFetch(`groups/${g._id}`, { method: 'DELETE' }))} aria-label="Delete group">✕</button>
                  </div>
                </div>
                {openGroup === g._id && <GroupProducts groupId={g._id} onError={setError} />}
              </li>
            ))}
          </ul>
          <button className="a-link" onClick={() => { const name = window.prompt(`New group in ${c.name}`); if (name) run(() => adminFetch('groups', { method: 'POST', body: { id: null, categoryId: c._id, name } })); }}>+ Add group</button>
        </section>
      ))}
    </>
  );
}

function GroupProducts({ groupId, onError }) {
  const [items, setItems] = useState(undefined);
  const reload = useCallback(() => {
    adminFetch(`groups/${groupId}/products`).then(setItems).catch((e) => onError(errText(e)));
  }, [groupId, onError]);
  useEffect(() => { reload(); }, [reload]);
  const move = ({ linkId, direction }) => adminFetch(`group-links/${linkId}/move`, { method: 'POST', body: { direction } }).then(reload);
  if (items === undefined) return <p className="a-muted a-small a-indent">Loading…</p>;
  if (!items.length) return <p className="a-muted a-small a-indent">No products yet. Assign them from a product&apos;s editor.</p>;
  return (
    <ol className="a-order">
      {items.map((it, i) => (
        <li key={it.linkId} className={it.isActive ? '' : 'is-off'}>
          <span>{it.name}{!it.isActive && <span className="a-tag-off">hidden</span>}</span>
          <span className="a-actions">
            <button className="a-btn a-btn-xs a-btn-ghost" disabled={i === 0} onClick={() => move({ linkId: it.linkId, direction: 'up' }).catch((e) => onError(errText(e)))} aria-label="Move up">↑</button>
            <button className="a-btn a-btn-xs a-btn-ghost" disabled={i === items.length - 1} onClick={() => move({ linkId: it.linkId, direction: 'down' }).catch((e) => onError(errText(e)))} aria-label="Move down">↓</button>
          </span>
        </li>
      ))}
    </ol>
  );
}

function CategoryForm({ value, onSave, onCancel }) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const upload = async (file) => {
    if (!file) return;
    const invalid = checkImageFile(file);
    if (invalid) return setErr(invalid);
    setErr(null); setBusy(true);
    try {
      const mediaKey = await uploadToMedia(file);
      setV((s) => ({ ...s, imageId: mediaKey, imageUrl: URL.createObjectURL(file) }));
    } catch { setErr('Upload failed. Please try again.'); } finally { setBusy(false); }
  };
  const set = (k, x) => setV((s) => ({ ...s, [k]: x }));
  return (
    <form className="a-card a-catform" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <h2>{v.id ? 'Edit category' : 'New category'}</h2>
      <div className="a-row3">
        <label className="a-field"><span>Name</span><input className="a-input" required maxLength={60} value={v.name} onChange={(e) => { set('name', e.target.value); if (!v.id) set('slug', slugify(e.target.value)); }} /></label>
        <label className="a-field"><span>Short name (menu pill)</span><input className="a-input" required maxLength={20} value={v.shortName} onChange={(e) => set('shortName', e.target.value)} /></label>
        <label className="a-field"><span>Web address</span><input className="a-input" required value={v.slug} onChange={(e) => set('slug', slugify(e.target.value))} /></label>
      </div>
      <label className="a-field"><span>Tagline</span><input className="a-input" maxLength={160} value={v.tagline} onChange={(e) => set('tagline', e.target.value)} /></label>
      <div className="a-row3">
        <label className="a-field"><span>Colour</span><input className="a-input a-color" type="color" value={v.color} onChange={(e) => set('color', e.target.value.toUpperCase())} /></label>
        <label className="a-field"><span>Background tint</span><input className="a-input a-color" type="color" value={v.tint} onChange={(e) => set('tint', e.target.value.toUpperCase())} /></label>
        <label className="a-field"><span>Illustration</span>
          <select className="a-input" value={v.heroShape} onChange={(e) => set('heroShape', e.target.value)}>{SHAPES.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
      </div>
      <div className="a-field">
        <span>Photo (optional, replaces the illustration in the menu and on the home page)</span>
        <div className="a-cat-photo">
          <div className="a-cat-photo-preview" style={{ background: v.tint }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {v.imageUrl ? <img src={v.imageUrl} alt="" /> : <Mock shape={v.heroShape} color={v.color} />}
          </div>
          <div className="a-actions" style={{ justifyContent: 'flex-start' }}>
            <label className={`a-btn a-btn-sm ${busy ? 'is-busy' : ''}`}>
              <input type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
              {busy ? 'Uploading…' : v.imageUrl ? 'Replace photo' : 'Upload photo'}
            </label>
            {v.imageUrl && <button type="button" className="a-btn a-btn-sm a-btn-danger" onClick={() => setV((s) => ({ ...s, imageId: null, imageUrl: null }))}>Use illustration</button>}
          </div>
        </div>
        {err && <p className="a-error">{err}</p>}
      </div>
      <div className="a-actions">
        <button type="button" className="a-btn" onClick={onCancel}>Cancel</button>
        <button className="a-btn a-btn-primary" disabled={busy}>Save category</button>
      </div>
    </form>
  );
}
