import { NextResponse } from 'next/server';
import { cfFetch, CF_API_SECRET } from '@/lib/cfApi';

function clientIp(request) {
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  const forwarded = request.headers.get('x-forwarded-for');
  return forwarded ? forwarded.split(',')[0].trim().slice(0, 64) : 'unknown';
}

export async function POST(request) {
  try {
    const { code } = await request.json().catch(() => ({}));
    if (!CF_API_SECRET) {
      return NextResponse.json({ ok: false, reason: 'unavailable' }, { status: 503 });
    }
    const res = await cfFetch('/studio/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-secret': CF_API_SECRET,
      },
      body: JSON.stringify({ code: typeof code === 'string' ? code : '', ip: clientIp(request) }),
    });
    const data = await res.json().catch(() => ({ ok: false, reason: 'unavailable' }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ ok: false, reason: 'unavailable' }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    const token = request.headers.get('x-studio-token') || '';
    const res = await cfFetch('/studio/session', {
      method: 'GET',
      headers: { 'x-studio-token': token },
    });
    const data = await res.json().catch(() => ({ pass: null, mockups: [] }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ pass: null, mockups: [] }, { status: 502 });
  }
}

export async function DELETE(request) {
  const token = request.headers.get('x-studio-token') || '';
  const res = await cfFetch('/studio/session', {
    method: 'DELETE',
    headers: { 'x-studio-token': token },
  }).catch(() => null);
  return NextResponse.json({ ok: Boolean(res?.ok) });
}
