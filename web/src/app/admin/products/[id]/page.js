'use client';

import { use, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminClient';
import ProductEditor from '@/components/admin/ProductEditor';

export default function EditProductPage({ params }) {
  const { id } = use(params);
  const isNew = id === 'new';
  const [state, setState] = useState(() => ({ product: isNew ? null : undefined, structure: undefined }));

  useEffect(() => {
    let alive = true;
    Promise.all([
      isNew ? Promise.resolve(null) : adminFetch(`products/${id}`),
      adminFetch('structure?withCounts=false'),
    ]).then(([product, structure]) => {
      if (alive) setState({ product, structure });
    }).catch(() => {});
    return () => { alive = false; };
  }, [id, isNew]);

  if (state.structure === undefined || (!isNew && state.product === undefined)) return <p className="a-muted">Loading…</p>;
  if (!isNew && state.product === null) return <p>Product not found.</p>;
  return <ProductEditor product={isNew ? null : state.product} structure={state.structure} key={id} />;
}
