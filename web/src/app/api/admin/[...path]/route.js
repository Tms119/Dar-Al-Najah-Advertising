import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { cfFetch } from '@/lib/cfApi';

const CATALOG_MUTATIONS = ['products', 'categories', 'groups', 'group-links', 'hero-slides'];

async function proxy(request, context) {
  const token = request.cookies.get('dan_admin_session')?.value;
  if (!token) {
    return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });
  }

  const { path: segments = [] } = await context.params;
  const subPath = segments.map((s) => encodeURIComponent(s)).join('/');
  const { search } = new URL(request.url);
  const targetPath = subPath === 'me' ? '/auth/me' : `/admin/${subPath}${search}`;

  const headers = new Headers();
  headers.set('Authorization', `Bearer ${token}`);
  const ct = request.headers.get('content-type');
  if (ct) headers.set('Content-Type', ct);
  const cl = request.headers.get('content-length');
  if (cl) headers.set('Content-Length', cl);

  let body;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  let res;
  try {
    res = await cfFetch(targetPath, { method: request.method, headers, body });
  } catch {
    return NextResponse.json({ error: 'Could not reach backend API' }, { status: 502 });
  }

  const text = await res.text();
  if (res.status === 401) {
    const out = new NextResponse(text || JSON.stringify({ error: 'Your session has ended' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
    out.cookies.delete('dan_admin_session');
    out.cookies.delete('dan_staff');
    return out;
  }

  if (
    res.ok &&
    request.method !== 'GET' &&
    CATALOG_MUTATIONS.some((prefix) => subPath === prefix || subPath.startsWith(`${prefix}/`))
  ) {
    revalidateTag('catalog', { expire: 0 });
    revalidatePath('/', 'layout');
    revalidatePath('/products', 'page');
    revalidatePath('/products/[id]', 'page');
  }

  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') || 'application/json' },
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
