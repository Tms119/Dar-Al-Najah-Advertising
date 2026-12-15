import { NextResponse } from 'next/server';

const SESSION_COOKIE = 'dan_admin_session';

export function proxy(request) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value ?? '';
  const hasSession = /^[0-9a-f]{64}$/.test(token);
  const isSignIn = pathname === '/admin/signin';

  if (!isSignIn && !hasSession) {
    const dest = request.nextUrl.clone();
    dest.pathname = '/admin/signin';
    dest.search = '';
    return NextResponse.redirect(dest);
  }
  if (isSignIn && hasSession) {
    const dest = request.nextUrl.clone();
    dest.pathname = '/admin';
    dest.search = '';
    return NextResponse.redirect(dest);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
};
