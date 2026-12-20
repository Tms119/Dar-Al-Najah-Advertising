'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from '@/lib/adminClient';

export default function AdminHeroBannerPage() {
  const [slides, setSlides] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    adminFetch('hero-slides')
      .then((d) => {
        if (!alive) return;
        setSlides(Array.isArray(d?.slides) ? d.slides : []);
        setProducts(Array.isArray(d?.products) ? d.products : []);
      })
      .catch((e) => {
        if (alive) setError(e?.message || 'Could not load hero banner settings');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const selectedSlugs = useMemo(() => new Set(slides.map((s) => s.slug)), [slides]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = products.filter((p) => !selectedSlugs.has(p.slug));
    if (!q) return pool.slice(0, 8);
    return pool.filter((p) => p.name.toLowerCase().includes(q) || p.slug.includes(q)).slice(0, 10);
  }, [products, selectedSlugs, query]);

  const addProduct = (p) => {
    if (slides.length >= 10 || selectedSlugs.has(p.slug)) return;
    setSlides((prev) => [
      ...prev,
      {
        slug: p.slug,
        short: p.name.split(' ').slice(0, 2).join(' ').slice(0, 24),
        subtitle: '',
      },
    ]);
    setQuery('');
    setNotice('');
  };

  const removeSlide = (idx) => {
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setNotice('');
  };

  const moveSlide = (idx, dir) => {
    setSlides((prev) => {
      const next = [...prev];
      const to = idx + dir;
      if (to < 0 || to >= next.length) return prev;
      [next[idx], next[to]] = [next[to], next[idx]];
      return next;
    });
    setNotice('');
  };

  const updateSlide = (idx, field, val) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
    setNotice('');
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await adminFetch('hero-slides', {
        method: 'PUT',
        body: JSON.stringify({ slides }),
      });
      setSlides(res.slides ?? slides);
      setNotice('Hero banner saved and published to the live site.');
    } catch (e) {
      setError(e?.message || 'Could not save hero banner');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="a-page">
      <div className="a-head">
        <div>
          <h1>Hero banner</h1>
          <p className="a-muted">Choose up to 10 products to show in the home page hero slideshow. Leave empty to use the 5 default category highlights.</p>
        </div>
        <button type="button" className="a-btn a-btn-ink" onClick={save} disabled={saving || loading}>
          {saving ? 'Saving…' : 'Save banner'}
        </button>
      </div>

      {error && <div className="a-alert a-alert-err" role="alert">{error}</div>}
      {notice && <div className="a-alert a-alert-ok" role="status">{notice}</div>}

      <div className="a-card" style={{ padding: 20, marginBottom: 20 }}>
        <h2 style={{ margin: '0 0 10px', fontSize: 16 }}>Add product to banner</h2>
        <input
          type="search"
          className="a-input"
          placeholder="Search any product by name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={loading || slides.length >= 10}
          style={{ width: '100%', maxWidth: 460 }}
        />
        {slides.length >= 10 && (
          <p className="a-muted" style={{ marginTop: 8, fontSize: 13 }}>Maximum of 10 banner products reached.</p>
        )}
        {!loading && searchResults.length > 0 && slides.length < 10 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10, marginTop: 14 }}>
            {searchResults.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => addProduct(p)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 8,
                  borderRadius: 12,
                  border: '1px solid var(--a-line, rgba(18,18,18,.12))',
                  background: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                {p.image ? (
                  <img src={p.image} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', flex: 'none' }} />
                ) : (
                  <span style={{ width: 40, height: 40, borderRadius: 8, background: '#eee', flex: 'none' }} />
                )}
                <span style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</strong>
                  <small style={{ color: '#666', fontSize: 11 }}>{p.isSubType ? 'Sub-type' : 'Product'} · + Add</small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="a-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Banner order ({slides.length})</h2>
          {slides.length > 0 && (
            <button type="button" className="a-btn" onClick={() => { setSlides([]); setNotice(''); }}>
              Reset to defaults
            </button>
          )}
        </div>

        {loading ? (
          <p className="a-muted">Loading…</p>
        ) : slides.length === 0 ? (
          <p className="a-muted">No custom products selected yet — the site will show the 5 built-in default highlights until you add products and click Save banner.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {slides.map((s, idx) => {
              const p = bySlug.get(s.slug);
              return (
                <div
                  key={s.slug}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '56px 1fr auto',
                    gap: 14,
                    alignItems: 'center',
                    padding: 12,
                    borderRadius: 14,
                    border: '1px solid var(--a-line, rgba(18,18,18,.12))',
                    background: '#fff',
                  }}
                >
                  {p?.image ? (
                    <img src={p.image} alt="" width={56} height={56} style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover' }} />
                  ) : (
                    <span style={{ width: 56, height: 56, borderRadius: 10, background: '#eee', display: 'block' }} />
                  )}

                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{idx + 1}. {p?.name || s.slug}</strong>
                      <span style={{ fontSize: 12, color: '#666' }}>/{s.slug}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 180px) 1fr', gap: 8 }}>
                      <input
                        type="text"
                        className="a-input"
                        maxLength={24}
                        placeholder="Short tab label"
                        value={s.short ?? ''}
                        onChange={(e) => updateSlide(idx, 'short', e.target.value)}
                      />
                      <input
                        type="text"
                        className="a-input"
                        maxLength={180}
                        placeholder="Custom short description (optional — uses product description)"
                        value={s.subtitle ?? ''}
                        onChange={(e) => updateSlide(idx, 'subtitle', e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="a-btn" onClick={() => moveSlide(idx, -1)} disabled={idx === 0} aria-label="Move up">↑</button>
                    <button type="button" className="a-btn" onClick={() => moveSlide(idx, 1)} disabled={idx === slides.length - 1} aria-label="Move down">↓</button>
                    <button type="button" className="a-btn" onClick={() => removeSlide(idx)} aria-label="Remove">✕</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
