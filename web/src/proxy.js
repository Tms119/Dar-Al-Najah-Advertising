import { NextResponse } from 'next/server';
import { convexAuthNextjsProxy, nextjsProxyRedirect } from '@/lib/convexAuth';
import { MAINTENANCE, maintenanceHtml, TESTER_HASH, TESTER_COOKIE, sha256Hex } from '@/lib/maintenance';

const banner = () => new NextResponse(maintenanceHtml(), {
  status: 503, // temporary: search engines keep the listing and retry
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '86400', 'Cache-Control': 'no-store' },
});

// While MAINTENANCE is on, every page (the admin and Mockup Studio included,
// signed in or not) shows the "new site coming soon" screen. Only a browser
// that opened the tester link sees the real site. Otherwise it guards the admin.
export default convexAuthNextjsProxy(async (request, { isAuthenticated }) => {
  const { pathname, searchParams } = request.nextUrl;

  if (MAINTENANCE) {
    const code = searchParams.get('tester');
    if (code !== null) {
      // drop ?tester= from the address, then remember (or forget) this browser
      const clean = request.nextUrl.clone();
      clean.searchParams.delete('tester');
      const res = NextResponse.redirect(clean);
      if (code === 'off') res.cookies.delete(TESTER_COOKIE);
      else if ((await sha256Hex(code)) === TESTER_HASH)
        res.cookies.set(TESTER_COOKIE, code, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    const saved = request.cookies.get(TESTER_COOKIE)?.value;
    if (!saved || (await sha256Hex(saved)) !== TESTER_HASH) return banner();
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const isSignIn = pathname === '/admin/signin';
    const authed = await isAuthenticated();
    if (!isSignIn && !authed) return nextjsProxyRedirect(request, '/admin/signin');
    if (isSignIn && authed) return nextjsProxyRedirect(request, '/admin');
  }
});

export const config = {
  // admin, plus every public page (so the screen can cover them). Skipped:
  // Next.js files, API and auth routes, and files with an extension
  // (images, robots.txt, sitemap.xml…).
  matcher: ['/admin', '/admin/:path*', '/((?!_next/|api/|auth/|admin|.*\\..*).*)'],
};
