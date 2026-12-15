'use client';

export async function adminFetch(path, { method = 'GET', body, headers } = {}) {
  const h = new Headers(headers);
  let payload = body;
  if (body !== undefined && !(body instanceof FormData) && typeof body !== 'string') {
    if (!h.has('Content-Type')) h.set('Content-Type', 'application/json');
    payload = JSON.stringify(body);
  }
  const url = path.startsWith('/api/') ? path : `/api/admin/${path.replace(/^\//, '')}`;
  const res = await fetch(url, {
    method,
    headers: h,
    body: payload,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
