const isDev = process.env.NODE_ENV !== 'production';

// Content Security Policy: only this site, Convex (data + uploaded images)
// and Vercel's preview toolbar may load resources.
// `admin` additionally lets the invoice PDF engine load its WebAssembly
// (data: URL) and run in a background worker (blob: URL). The public site
// keeps the stricter policy.
const mediaOrigin = process.env.NEXT_PUBLIC_MEDIA_URL
  ? (() => { try { return new URL(process.env.NEXT_PUBLIC_MEDIA_URL).origin; } catch { return ''; } })()
  : '';

const buildCsp = ({ admin }) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${admin ? " 'wasm-unsafe-eval'" : ''}${isDev ? " 'unsafe-eval'" : ''} https://vercel.live https://va.vercel-scripts.com`,
  ...(admin ? ["worker-src 'self' blob:"] : []),
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://*.workers.dev${mediaOrigin ? ` ${mediaOrigin}` : ''} https://vercel.com https://vercel.live`,
  "font-src 'self' data: https://vercel.live",
  `connect-src 'self'${admin ? ' data: blob:' : ''} https://va.vercel-scripts.com https://vercel.live wss://ws-us3.pusher.com`,
  "frame-src https://vercel.live https://www.google.com", // Google Maps embed in the footer
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const commonHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Metadata always goes in the <head> (no streaming), so every crawler, AI
  // answer engines and link previews included, reads titles and descriptions.
  htmlLimitedBots: /.*/,
  images: {
    // Product & mockup media live pre-sized on Cloudflare R2 behind Cloudflare
    // Edge Cache, avoiding Vercel Image Optimization transformations cleanly.
    unoptimized: true,
  },
  async headers() {
    return [
      { source: '/:path*', headers: commonHeaders },
      // everything except /admin gets the strict policy (one CSP header per page)
      { source: '/((?!admin(?:/|$)).*)', headers: [{ key: 'Content-Security-Policy', value: buildCsp({ admin: false }) }] },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: buildCsp({ admin: true }) },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
      { source: '/studio/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ];
  },
  // one public address: www and the project's Vercel addresses all go to
  // https://daralnajahadv.ae, keeping the page path
  async redirects() {
    const hosts = [
      'www\\.daralnajahadv\\.ae',
      'daralnajah\\.vercel\\.app',
      'daralnajah-daralnajahadvofficial-2373\\.vercel\\.app',
      'daralnajah-git-main-daralnajahadvofficial-2373\\.vercel\\.app',
    ];
    return [
      { source: '/products/leaflet', destination: '/products/flyers', permanent: true },
      {
        source: '/:path*',
        has: [{ type: 'host', value: `(${hosts.join('|')})` }],
        destination: 'https://daralnajahadv.ae/:path*',
        permanent: true,
      },
    ];
  },
  // The Mockup Studio is its own site: point a subdomain such as
  // studio.daralnajahadv.ae at this project and its home page is the studio.
  async rewrites() {
    return {
      beforeFiles: [{ source: '/', has: [{ type: 'host', value: 'studio\\..+' }], destination: '/studio' }],
    };
  },
};

export default nextConfig;
