import { NextResponse } from 'next/server';
import { convexAuthNextjsProxy, nextjsProxyRedirect } from '@/lib/convexAuth';
import { MAINTENANCE, maintenanceHtml } from '@/lib/maintenance';

// Guards the admin area, and while MAINTENANCE is on shows the "new site
// coming soon" screen on every public page, to everyone (staff included:
// they check the real site on a local copy or a Vercel preview).
export default convexAuthNextjsProxy(async (request, { isAuthenticated }) => {
  const { pathname } = request.nextUrl;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const isSignIn = pathname === '/admin/signin';
    const authed = await isAuthenticated();
    if (!isSignIn && !authed) return nextjsProxyRedirect(request, '/admin/signin');
    if (isSignIn && authed) return nextjsProxyRedirect(request, '/admin');
    return;
  }

  if (MAINTENANCE) {
    return new NextResponse(maintenanceHtml(), {
      status: 503, // temporary: search engines keep the listing and retry
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '86400', 'Cache-Control': 'no-store' },
    });
  }
});

export const config = {
  // admin, plus every public page while MAINTENANCE is on. Skipped: Next.js
  // files, API and auth routes, the Mockup Studio, and files with an extension
  // (images, robots.txt, sitemap.xml…). When going live, set MAINTENANCE to
  // false and drop the second pattern so public pages skip the proxy again.
  matcher: ['/admin', '/admin/:path*', '/((?!_next/|api/|auth/|studio|admin|.*\\..*).*)'],
};
