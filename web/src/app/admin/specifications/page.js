'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useConvex, useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import Mock from '@/components/Mock';
import SpecEditor from '@/components/admin/SpecEditor';
import { errorMessage } from '@/lib/errors';
import { thumbUrl } from '@/lib/imageLoader';

function summarizeProduct(specs, features, variants) {
  const cleanCount = (rows) => rows.filter((r) => r.label.trim() && r.values.some((v) => v.trim())).length;
  const hiddenCount = (rows) => rows.filter((r) => r.label.trim() && r.values.some((v) => v.trim()) && r.hidden).length;
  return {
    specCount: cleanCount(specs) + variants.reduce((n, v) => n + cleanCount(v.specs), 0),
    hiddenSpecCount: hiddenCount(specs) + variants.reduce((n, v) => n + hiddenCount(v.specs), 0),
    featureCount: features.filter((f) => f.trim()).length,
  };
}

function ProductSpecPanel({ product, onSaved }) {
  const saveSpecs = useMutation(api.admin.saveProductSpecs);
  const [specs, setSpecs] = useState(() => product.specs ?? []);
  const [features, setFeatures] = useState(() => product.features ?? []);
  const [variants, setVariants] = useState(() => product.variants ?? []);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const [error, setError] = useState(null);

  const onVariantChange = (idx, patch) => {
    setDirty(true);
    setVariants((cur) => cur.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const onSave = async (e) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const variantSpecs = variants.map((v, index) => ({
        index,
        specs: v.specs,
        features: v.features,
      }));
      await saveSpecs({
        id: product._id,
        specs,
        features,
        variantSpecs,
      });
      setDirty(false);
      setSavedAt(Date.now());
      onSaved(product._id, { ...product, specs, features, variants }, summarizeProduct(specs, features, variants));
    } catch (err) {
      setError(errorMessage(err, 'Could not save specifications. Check the fields and try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSave} className="a-spec-panel">
      <div className="a-card a-spec-banner">
        <div>
          <h2>{product.name}</h2>
          <p className="a-muted a-small">
            /{product.slug}
            {variants.length > 0 ? ` · ${variants.length} variant${variants.length === 1 ? '' : 's'}` : ''}
          </p>
        </div>
        <div className="a-head-actions">
          {savedAt > 0 && !dirty && <span className="a-spec-saved">Saved</span>}
          <Link href={`/admin/products/${product._id}`} className="a-btn a-btn-sm">Edit product</Link>
          {product.isActive && (
            <a href={`/products/${product.slug}`} target="_blank" rel="noreferrer" className="a-btn a-btn-sm a-btn-ghost">View ↗</a>
          )}
          <button type="submit" className="a-btn a-btn-primary" disabled={saving}>
            {saving ? 'Saving…' : dirty ? 'Save changes*' : 'Save changes'}
          </button>
        </div>
      </div>

      {error && <p className="a-error" role="alert">{error}</p>}

      <SpecEditor
        specs={specs}
        onSpecsChange={(next) => { setDirty(true); setSpecs(next); }}
        features={features}
        onFeaturesChange={(next) => { setDirty(true); setFeatures(next); }}
        variants={variants}
        onVariantChange={onVariantChange}
      />
    </form>
  );
}

function AdminSpecificationsInner() {
  const convex = useConvex();
  const searchParams = useSearchParams();
  const initialSlugOrId = searchParams.get('product') ?? '';
  const [products, setProducts] = useState(undefined);
  const [refreshing, setRefreshing] = useState(false);

  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [filter, setFilter] = useState('all');
  const [pickedId, setPickedId] = useState(null);

  const [productCache, setProductCache] = useState({});

  const refreshList = useCallback(async () => {
    setRefreshing(true);
    try {
      setProductCache({});
      setProducts(await convex.query(api.admin.listProducts, {}));
    } finally {
      setRefreshing(false);
    }
  }, [convex]);

  useEffect(() => {
    let alive = true;
    convex.query(api.admin.listProducts, {}).then((rows) => { if (alive) setProducts(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [convex]);

  const cats = useMemo(() => {
    const m = new Map();
    (products ?? []).forEach((p) => m.set(p.categorySlug ?? 'none', p.categoryName));
    return [...m.entries()];
  }, [products]);

  const list = useMemo(() => (products ?? [])
    .filter((p) => cat === 'all' || (p.categorySlug ?? 'none') === cat)
    .filter((p) => {
      if (filter === 'withSpecs') return p.specCount > 0;
      if (filter === 'hiddenSpecs') return p.hiddenSpecCount > 0;
      if (filter === 'noSpecs') return p.specCount === 0;
      return true;
    })
    .filter((p) => !q || `${p.name} ${p.slug} ${p.groupName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.categoryName.localeCompare(b.categoryName) || a.name.localeCompare(b.name)), [products, q, cat, filter]);

  const activeId = useMemo(() => {
    if (pickedId && (products ?? []).some((p) => p._id === pickedId)) return pickedId;
    if (initialSlugOrId && products?.length) {
      const match = products.find((p) => p._id === initialSlugOrId || p.slug === initialSlugOrId);
      if (match) return match._id;
    }
    return list[0]?._id ?? null;
  }, [pickedId, initialSlugOrId, products, list]);

  useEffect(() => {
    if (!activeId || activeId in productCache) return;
    let alive = true;
    convex.query(api.admin.getProduct, { id: activeId }).then((doc) => {
      if (alive) setProductCache((c) => ({ ...c, [activeId]: doc }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [convex, activeId, productCache]);

  const selected = !activeId ? null : productCache[activeId];

  const onSaved = (id, updatedDoc, summary) => {
    setProductCache((c) => ({ ...c, [id]: updatedDoc }));
    setProducts((cur) => cur?.map((p) => (p._id === id ? { ...p, ...summary } : p)));
  };

  return (
    <>
      <header className="a-head">
        <div>
          <h1>Product Specifications</h1>
          <p className="a-muted">Turn specifications on/off or edit specification text, options, and add-ons for any product.</p>
        </div>
        <button type="button" className="a-btn" onClick={refreshList} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </header>

      <div className="a-toolbar">
        <input className="a-input" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="a-input" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {cats.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
        </select>
        <select className="a-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All products</option>
          <option value="withSpecs">Has specifications</option>
          <option value="hiddenSpecs">Has turned-off specs</option>
          <option value="noSpecs">No specs yet</option>
        </select>
        <span className="a-muted a-small">{products ? `${list.length} of ${products.length}` : ''}</span>
      </div>

      {products === undefined ? (
        <p className="a-muted">Loading…</p>
      ) : (
        <div className="a-spec-layout">
          <aside className="a-card a-spec-sidebar" aria-label="Product list">
            {list.length === 0 ? (
              <p className="a-muted a-small">No matching products.</p>
            ) : (
              <ul className="a-spec-picker">
                {list.map((p) => {
                  const on = p._id === activeId;
                  return (
                    <li key={p._id}>
                      <button
                        type="button"
                        className={`a-spec-pick ${on ? 'is-active' : ''}`}
                        onClick={() => setPickedId(p._id)}
                      >
                        <span className="a-thumb">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.image ? <img src={thumbUrl(p.image, 96)} alt="" loading="lazy" /> : <Mock shape={p.mockupShape} color={p.color} />}
                        </span>
                        <span className="a-spec-pick-body">
                          <b>{p.name}</b>
                          <small className="a-muted">{p.categoryName} · {p.groupName}</small>
                        </span>
                        <span className="a-spec-count">
                          {p.specCount}
                          {p.hiddenSpecCount > 0 && <em title="Turned off specs"> ({p.hiddenSpecCount} off)</em>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <div className="a-spec-main">
            {!activeId ? (
              <div className="a-card"><p className="a-muted">Select a product on the left to manage its specifications.</p></div>
            ) : selected === null ? (
              <div className="a-card"><p className="a-muted">Product not found.</p></div>
            ) : selected === undefined || selected._id !== activeId ? (
              <div className="a-card"><p className="a-muted">Loading product specifications…</p></div>
            ) : (
              <ProductSpecPanel key={selected._id} product={selected} onSaved={onSaved} />
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminSpecificationsPage() {
  return (
    <Suspense fallback={<p className="a-muted">Loading…</p>}>
      <AdminSpecificationsInner />
    </Suspense>
  );
}
