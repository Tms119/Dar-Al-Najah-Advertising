import { NextResponse } from 'next/server';
import { cfFetch } from '@/lib/cfApi';

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const res = await cfFetch('/auth/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ error: 'Sign in failed' }));
    if (!res.ok) return NextResponse.json({ error: data.error || 'Sign in failed' }, { status: res.status });

    const out = NextResponse.json({ ok: true, user: data.user });
    const secure = process.env.NODE_ENV === 'production';
    out.cookies.set('dan_admin_session', data.token, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
    out.cookies.set('dan_staff', '1', {
      httpOnly: false,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
    return out;
  } catch {
    return NextResponse.json({ error: 'Could not reach authentication service' }, { status: 502 });
  }
}
