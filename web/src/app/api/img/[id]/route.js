import { NextResponse } from 'next/server';
import sharp from 'sharp';

export const runtime = 'nodejs';

const ID_RE = /^[0-9a-f-]{16,64}$/i;
const WIDTHS = [96, 256, 480, 960, 1440];
const CACHE_CONTROL = 'public, max-age=31536000, s-maxage=31536000, immutable';

function snapWidth(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 960;
  for (const w of WIDTHS) if (n <= w) return w;
  return WIDTHS[WIDTHS.length - 1];
}

export async function GET(request, { params }) {
  const { id } = await params;
  if (!ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid image id' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const base = process.env.NEXT_PUBLIC_CONVEX_URL?.replace(/\/$/, '');
  if (!base) {
    return NextResponse.json({ error: 'Storage URL not configured' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }

  const w = snapWidth(request.nextUrl.searchParams.get('w'));
  let upstream;
  try {
    upstream = await fetch(`${base}/api/storage/${id}`);
  } catch {
    return new NextResponse(null, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }

  if (!upstream.ok) {
    return new NextResponse(null, { status: upstream.status === 404 ? 404 : 502, headers: { 'Cache-Control': 'no-store' } });
  }

  const contentType = upstream.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) {
    return new NextResponse(null, { status: 415, headers: { 'Cache-Control': 'no-store' } });
  }

  const input = Buffer.from(await upstream.arrayBuffer());
  if (contentType === 'image/svg+xml') {
    return new NextResponse(input, { headers: { 'Content-Type': contentType, 'Cache-Control': CACHE_CONTROL } });
  }

  try {
    const out = await sharp(input)
      .rotate()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
    return new NextResponse(out, { headers: { 'Content-Type': 'image/webp', 'Cache-Control': CACHE_CONTROL } });
  } catch {
    return new NextResponse(input, { headers: { 'Content-Type': contentType, 'Cache-Control': CACHE_CONTROL } });
  }
}
