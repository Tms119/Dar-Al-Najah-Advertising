'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Mock from '@/components/Mock';
import Toggle from '@/components/admin/Toggle';
import { adminFetch } from '@/lib/adminClient';
import { errorMessage } from '@/lib/errors';

export default function AdminProducts() {
  const [products, setProducts] = useState(undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [status, setStatus] = useState('all');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      setProducts(await adminFetch('products'));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    adminFetch('products').then((rows) => { if (alive) setProducts(rows); }).catch((e) => { if (alive) setError(errorMessage(e)); });
    return () => { alive = false; };
  }, []);

  const cats = useMemo(() => {
    const m = new Map();
    (products ?? []).forEach((p) => m.set(p.categorySlug ?? 'none', p.categoryName));
    return [...m.entries()];
  }, [products]);

  const list = useMemo(() => (products ?? [])
    .filter((p) => cat === 'all' || (p.categorySlug ?? 'none') === cat)
    .filter((p) => status === 'all' || (status === 'live' ? p.isActive : !p.isActive))
    .filter((p) => !q || `${p.name} ${p.slug} ${p.groupName}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.categoryName.localeCompare(b.categoryName) || a.name.localeCompare(b.name)), [products, q, cat, status]);

  const onToggleActive = async (p, next) => {
    setError(null);
    setProducts((cur) => cur?.map((x) => (x._id === p._id ? { ...x, isActive: next } : x)));
    try {
      await adminFetch(`products/${p._id}/active`, { method: 'PATCH', body: { value: next } });
    } catch (e) {
      setProducts((cur) => cur?.map((x) => (x._id === p._id ? { ...x, isActive: p.isActive } : x)));
      setError(errorMessage(e, `Could not update Live status for "${p.name}".`));
    }
  };

  const onToggleFeatured = async (p, next) => {
    setError(null);
    setProducts((cur) => cur?.map((x) => (x._id === p._id ? { ...x, isFeatured: next } : x)));
    try {
      await adminFetch(`products/${p._id}/featured`, { method: 'PATCH', body: { value: next } });
    } catch (e) {
      setProducts((cur) => cur?.map((x) => (x._id === p._id ? { ...x, isFeatured: p.isFeatured } : x)));
      setError(errorMessage(e, `Could not update Featured status for "${p.name}".`));
    }
  };

  const onDelete = async (p) => {
    if (!window.confirm(`Permanently delete "${p.name}"? This removes it from every menu and deletes its photos. This can't be undone.\n\nTip: switch it off instead if you might want it back.`)) return;
    setError(null);
    try {
      await adminFetch(`products/${p._id}`, { method: 'DELETE' });
      setProducts((cur) => cur?.filter((x) => x._id !== p._id));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <>
      <header className="a-head">
        <div>
          <h1>Products</h1>
          <p className="a-muted">Switch a product off to hide it from the menu and catalogue instantly.</p>
        </div>
        <div className="a-head-actions">
          <button type="button" className="a-btn" onClick={refresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : '↻ Refresh'}</button>
          <Link href="/admin/products/new" className="a-btn a-btn-primary">+ New product</Link>
        </div>
      </header>

      <div className="a-toolbar">
        <input className="a-input" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="a-input" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {cats.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
        </select>
        <select className="a-input" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">Live + hidden</option>
          <option value="live">Live only</option>
          <option value="hidden">Hidden only</option>
        </select>
        <span className="a-muted a-small">{products ? `${list.length} of ${products.length}` : ''}</span>
      </div>
      {error && <p className="a-error" role="alert">{error}</p>}

      <div className="a-card a-table-wrap">
        {products === undefined ? <p className="a-muted">Loading…</p> : (
          <table className="a-table prod-table">
            <thead>
              <tr><th>Product</th><th>Category</th><th>Live</th><th>Featured</th><th aria-label="Actions" /></tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p._id} className={p.isActive ? '' : 'is-off'}>
                  <td>
                    <Link href={`/admin/products/${p._id}`} className="a-prod">
                      <span className="a-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.image ? <img src={p.image} alt="" loading="lazy" /> : <Mock shape={p.mockupShape} color={p.color} />}
                      </span>
                      <span><b>{p.name}</b><small className="a-muted">/{p.slug}</small></span>
                    </Link>
                  </td>
                  <td><span className="a-tag" style={{ '--c': p.color }}>{p.categoryName}</span><div className="a-muted a-small">{p.groupName}{p.menuCount > 1 ? ` +${p.menuCount - 1}` : ''}</div></td>
                  <td><Toggle checked={p.isActive} onChange={(v) => onToggleActive(p, v)} label={`Show ${p.name} on website`} /></td>
                  <td><Toggle checked={p.isFeatured} onChange={(v) => onToggleFeatured(p, v)} label={`Feature ${p.name} on home page`} /></td>
                  <td className="a-actions">
                    <Link href={`/admin/specifications?product=${p._id}`} className="a-btn a-btn-sm">Specs</Link>
                    <Link href={`/admin/products/${p._id}`} className="a-btn a-btn-sm">Edit</Link>
                    {p.isActive && p.categorySlug && <a href={`/products/${p.slug}`} target="_blank" rel="noreferrer" className="a-btn a-btn-sm a-btn-ghost" title="View on website">↗</a>}
                    <button className="a-btn a-btn-sm a-btn-danger" onClick={() => onDelete(p)} title="Delete">✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
