import { NextResponse } from 'next/server';
import { cfFetch } from '@/lib/cfApi';

export async function POST(request) {
  const token = request.cookies.get('dan_admin_session')?.value;
  if (!token) return NextResponse.json({ error: 'Please sign in first' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const res = await cfFetch('/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: 'Failed' }));
  return NextResponse.json(data, { status: res.status });
}
