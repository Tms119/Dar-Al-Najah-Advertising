'use client';

import { use, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminClient';
import InvoiceEditor from '@/components/admin/InvoiceEditor';

export default function InvoicePage({ params }) {
  const { id } = use(params);
  const isNew = id === 'new';
  const [state, setState] = useState(() => ({ invoice: isNew ? null : undefined, settings: undefined }));

  useEffect(() => {
    let alive = true;
    Promise.all([
      isNew ? Promise.resolve(null) : adminFetch(`invoices/${id}`),
      adminFetch('invoices/settings'),
    ]).then(([invoice, settings]) => {
      if (alive) setState({ invoice, settings });
    }).catch(() => {});
    return () => { alive = false; };
  }, [id, isNew]);

  if (state.settings === undefined || (!isNew && state.invoice === undefined)) {
    return <p className="a-muted">Loading…</p>;
  }
  if (!isNew && state.invoice === null) return <p>Invoice not found.</p>;
  return <InvoiceEditor invoice={isNew ? null : state.invoice} settings={state.settings} key={state.invoice?._id ?? 'new'} />;
}
