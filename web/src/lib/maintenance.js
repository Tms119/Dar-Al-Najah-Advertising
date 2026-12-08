import { COMPANY, telHref, waLink } from '@/data/site';

/* "We're working on the site" screen. While MAINTENANCE is true the proxy
   (src/proxy.js) shows this to every visitor, signed in or not, on every
   page including the admin, with a 503 so search engines keep the old
   listing and check back later. Only the tester link gets past it. Only on the live site: local dev and
   Vercel previews always show the real site. Set SHOW_ON_LIVE to false to go live. */
const SHOW_ON_LIVE = false;
export const MAINTENANCE = SHOW_ON_LIVE && process.env.VERCEL_ENV === 'production';

/* Tester link: https://daralnajahadv.ae/?tester=<code> lets one browser see
   the real site (and the admin) for 30 days while the screen is up.
   ?tester=off signs it out. Only the code's SHA-256 is stored here; to
   change the code, put the hash of a new one here and push (old links stop). */
export const TESTER_HASH = '837c23158be57413638d82f2469e64ff5ad8139ea3aeda8006917ea433021746';
export const TESTER_COOKIE = 'dan_tester';

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function maintenanceHtml() {
  const wa = esc(waLink("Hi Dar Al Najah! I'd like to ask about a print job."));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(COMPANY.full)} · New website coming soon</title>
<link rel="icon" href="/icon.png">
<style>
  :root { --bg:#F6F2EC; --ink:#121212; --muted:#5d5a55; --cyan:#21AAE1; --pink:#FF3D7F; --yellow:#FFB800; --blue:#2B3BFF; }
  * { box-sizing: border-box; margin: 0; }
  html, body { height: 100%; }
  body {
    min-height: 100%; display: grid; place-items: center; padding: 24px; overflow-x: hidden;
    background: var(--bg); color: var(--ink);
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  /* drifting ink blobs */
  .ink { position: fixed; border-radius: 50%; filter: blur(60px); opacity: .55; z-index: 0; animation: drift 16s ease-in-out infinite alternate; }
  .ink.c { width: 46vmax; height: 46vmax; background: var(--cyan); top: -18vmax; left: -14vmax; }
  .ink.m { width: 40vmax; height: 40vmax; background: var(--pink); bottom: -18vmax; right: -12vmax; animation-delay: -5s; animation-duration: 19s; }
  .ink.y { width: 30vmax; height: 30vmax; background: var(--yellow); top: 40%; left: 55%; animation-delay: -9s; animation-duration: 22s; opacity: .45; }
  @keyframes drift { 0% { transform: translate(0,0) scale(1); } 50% { transform: translate(6vmax,4vmax) scale(1.12); } 100% { transform: translate(-4vmax,6vmax) scale(.94); } }
  /* registration-mark grain */
  body::after { content: ""; position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: .35;
    background-image: radial-gradient(rgba(0,0,0,.18) 1px, transparent 1px); background-size: 18px 18px; }

  .card {
    position: relative; z-index: 1; width: min(640px, 100%); padding: clamp(28px, 6vw, 56px) clamp(22px, 6vw, 56px);
    border-radius: 32px; background: rgba(255,255,255,.72); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    box-shadow: 0 40px 90px -40px rgba(0,0,0,.35), inset 0 0 0 1px rgba(255,255,255,.8);
    text-align: center; animation: rise .9s cubic-bezier(.2,.8,.2,1) both;
  }
  @keyframes rise { from { opacity: 0; transform: translateY(28px) scale(.98); } }
  .logo { width: min(260px, 70%); height: auto; display: block; margin: 0 auto 26px; animation: float 5s ease-in-out infinite; }
  @keyframes float { 50% { transform: translateY(-8px) rotate(-1deg); } }

  /* the press: a sheet rolling through with CMYK being laid down */
  .press { position: relative; height: 64px; margin: 0 auto 30px; width: min(360px, 100%); }
  .roller { position: absolute; left: 0; right: 0; height: 14px; border-radius: 999px; background: linear-gradient(#2a2a2a, #121212 60%, #3a3a3a); }
  .roller.top { top: 0; } .roller.bot { bottom: 0; }
  .roller::after { content: ""; position: absolute; inset: 3px 0; border-radius: inherit;
    background: repeating-linear-gradient(90deg, transparent 0 14px, rgba(255,255,255,.18) 14px 16px); animation: spin .6s linear infinite; }
  @keyframes spin { to { background-position: 16px 0; } }
  .sheet { position: absolute; top: 14px; bottom: 14px; left: 0; right: 0; overflow: hidden; background: #fff; box-shadow: inset 0 0 0 1px #e9e4dc; }
  .sheet i { position: absolute; top: 0; bottom: 0; width: 42%; animation: print 2.4s cubic-bezier(.6,0,.4,1) infinite; }
  .sheet i:nth-child(1) { background: var(--cyan); animation-delay: 0s; }
  .sheet i:nth-child(2) { background: var(--pink); animation-delay: .6s; }
  .sheet i:nth-child(3) { background: var(--yellow); animation-delay: 1.2s; }
  .sheet i:nth-child(4) { background: var(--ink); animation-delay: 1.8s; }
  @keyframes print { 0% { transform: translateX(-100%); } 100% { transform: translateX(340%); } }

  .eyebrow { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; background: var(--ink); color: #fff;
    font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .eyebrow b { width: 8px; height: 8px; border-radius: 50%; background: #25D366; animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.7); opacity: .4; } }
  h1 { margin: 18px 0 14px; font-size: clamp(30px, 6.4vw, 50px); line-height: 1; font-weight: 900; letter-spacing: -.02em; text-transform: uppercase; }
  h1 span { display: inline-block; animation: word .7s cubic-bezier(.2,.8,.2,1) both; }
  h1 span:nth-child(2) { animation-delay: .12s; } h1 span:nth-child(3) { animation-delay: .24s; } h1 span:nth-child(4) { animation-delay: .36s; }
  h1 em { font-style: normal; background: linear-gradient(90deg, var(--cyan), var(--pink), var(--yellow), var(--cyan)); background-size: 300% 100%;
    -webkit-background-clip: text; background-clip: text; color: transparent; animation: word .7s .36s cubic-bezier(.2,.8,.2,1) both, shine 6s linear infinite; }
  @keyframes word { from { opacity: 0; transform: translateY(18px); } }
  @keyframes shine { to { background-position: 300% 0; } }
  p { max-width: 440px; margin: 0 auto; font-size: 16.5px; line-height: 1.55; color: var(--muted); }
  .dots { display: inline-flex; gap: 4px; margin-left: 2px; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; animation: dot 1.2s ease-in-out infinite; }
  .dots i:nth-child(2) { animation-delay: .15s; } .dots i:nth-child(3) { animation-delay: .3s; }
  @keyframes dot { 40% { transform: translateY(-5px); } }
  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 28px; }
  .btn { display: inline-flex; align-items: center; gap: 8px; padding: 14px 22px; border-radius: 999px; font-weight: 700; font-size: 15px; text-decoration: none;
    transition: transform .2s, box-shadow .2s; }
  .btn:hover { transform: translateY(-2px); }
  .btn.wa { background: #25D366; color: #fff; box-shadow: 0 12px 24px -12px #25D366; }
  .btn.call { background: #fff; color: var(--ink); box-shadow: inset 0 0 0 1px #e2ddd5; }
  .foot { margin-top: 22px; font-size: 13px; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
</style>
</head>
<body>
  <i class="ink c"></i><i class="ink m"></i><i class="ink y"></i>
  <main class="card">
    <img class="logo" src="/brand/logo-1200.webp" alt="${esc(COMPANY.full)}" width="1200" height="602">
    <div class="press" aria-hidden="true">
      <span class="roller top"></span>
      <span class="sheet"><i></i><i></i><i></i><i></i></span>
      <span class="roller bot"></span>
    </div>
    <span class="eyebrow"><b></b>We're open as usual</span>
    <h1><span>Our</span> <span>new</span> <span>site</span> <span><em>is on the press</em></span></h1>
    <p>We're putting the finishing touches on our new website<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><br>
      Need printing today? Message us and we'll reply fast.</p>
    <div class="actions">
      <a class="btn wa" href="${wa}" target="_blank" rel="noopener noreferrer">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .3-3.4-.7-2.9-1.1-4.7-4.1-4.8-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.6-.1 1.2z"/></svg>
        WhatsApp us
      </a>
      <a class="btn call" href="${esc(telHref)}">Call ${esc(COMPANY.phone)}</a>
    </div>
    <div class="foot">${esc(COMPANY.address)} · ${esc(COMPANY.hours)}</div>
  </main>
</body>
</html>`;
}
