import { NextResponse } from 'next/server';
import { cfFetch } from '@/lib/cfApi';

export async function POST(request) {
  const token = request.cookies.get('dan_admin_session')?.value;
  if (token) {
    await cfFetch('/auth/signout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('dan_admin_session');
  res.cookies.delete('dan_staff');
  return res;
}
