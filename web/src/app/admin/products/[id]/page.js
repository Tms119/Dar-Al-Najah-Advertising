'use client';

import { use, useEffect, useState } from 'react';
import { useConvex } from 'convex/react';
import { api } from '@convex/_generated/api';
import ProductEditor from '@/components/admin/ProductEditor';

export default function EditProductPage({ params }) {
  const { id } = use(params);
  const isNew = id === 'new';
  const convex = useConvex();
  const [state, setState] = useState(() => ({ product: isNew ? null : undefined, structure: undefined }));

  useEffect(() => {
    let alive = true;
    Promise.all([
      isNew ? Promise.resolve(null) : convex.query(api.admin.getProduct, { id }),
      convex.query(api.admin.structure, { withCounts: false }),
    ]).then(([product, structure]) => {
      if (alive) setState({ product, structure });
    }).catch(() => {});
    return () => { alive = false; };
  }, [convex, id, isNew]);

  if (state.structure === undefined || (!isNew && state.product === undefined)) return <p className="a-muted">Loading…</p>;
  if (!isNew && state.product === null) return <p>Product not found.</p>;
  return <ProductEditor product={isNew ? null : state.product} structure={state.structure} key={id} />;
}
