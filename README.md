# Dar Al Najah Advertising

The website and internal dashboard for **Dar Al Najah Advertising**, a printing, signboard, embroidery, gifting, sticker, exhibition and woven label business in Dubai.

Customers browse a live product catalogue and talk to the shop on WhatsApp. Staff run the business from a private admin dashboard: products, specifications and menus, invoices with PDF and WhatsApp sending, and access passes for the **Mockup Studio**, an invite-only workspace where customers generate AI mockups of their logo on a product.

**Live site:** [daralnajahadv.ae](https://daralnajahadv.ae)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-backend-3178C6?logo=typescript&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-hosting-black?logo=vercel)

---

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Data model](#data-model)
- [Security](#security)
- [Performance](#performance)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Deployment](#deployment)

---

## Features

### Public website

- **Live catalogue**: hundreds of products and sub-types across Printing Services, Digital & Offset Printing, Woven Labels, Signboard & PVC Sticker, Customised Gift Items, Stickers & Graphics, Exhibition Stands, Fabric Printing and Vehicle Branding. The mega menu, footer, home page and catalogue are driven by Cloudflare D1, with instant on-demand cache revalidation whenever an admin makes an edit.
- **Home showcases**: a responsive promotional banner slideshow below the hero, featured bestsellers slider, sticky category stack, asymmetric spotlight bento grid, Google reviews and FAQ.
- **Woven Labels page** (`/woven-labels`): laid out like the other category pages (tabs, search, group chips), with 21 label styles in four groups (label types, folds and finishes, labels by product, manufacturing and supply), each with a photo, description and WhatsApp button.
- **Exhibition Stands page** (`/exhibitions`): gallery showcase of booths, pop-up displays and event signage.
- **Product pages**: gallery photos (or SVG illustrations), editable specifications, options, and "Often ordered together" recommendations. There are no prices online: every product has an "Ask on WhatsApp" button with a pre-filled message.
- **WhatsApp first**: the header, hero, product pages, contact page and a floating button all open a WhatsApp chat with the shop.
- **Motion & navigation UX**: smooth scroll reveals, marquees, throttled intent prefetching and a full-screen navigation preloader. A "lite" mode reduces effects on low-end devices, data saver or reduced motion.
- **SEO**: per-page metadata, a generated sitemap and robots file, an Open Graph image, `llms.txt`, and `LocalBusiness` / `Service` / `BreadcrumbList` structured data.
- **Responsive**: designed for phones, tablets and desktop.

### Admin dashboard (`/admin`, staff only)

- **Products & specifications**: create and edit products and sub-types with descriptions, reorderable WebP photo uploads to R2, editable specification rows (toggleable per row), illustrations, featured and live toggles, and placement in one or more menu groups.
- **Menu & categories**: manage categories and groups, reorder everything, and hide a category in one click.
- **Invoices**:
  - catalogue products or custom lines, 5% UAE VAT, discounts and due dates
  - sequential numbering (`INV-2026-0001`) and a draft, issued, paid or void lifecycle
  - **PDF download** in the site's visual style, generated in the browser
  - **WhatsApp sending** to the customer's own number, with a ready message and the PDF
  - list view with clickable rows, quick actions (download, WhatsApp, mark paid with undo), overdue tracking, sortable columns and per-customer history
- **Studio access**: create a pass for a customer (a 10 character code, 3 generations), copy the code or a direct link, see usage, top up, switch off or delete, and browse every mockup generated.
- **Team**: staff accounts are created by an existing admin. There is no public sign-up.
- **Responsive admin**: a sidebar on desktop, an icon rail on tablets, and a drawer with a fixed action bar on phones.

### Mockup Studio (`/studio`, invite only)

- Part of the main site (same menu, footer and WhatsApp button) but invite only: it asks for an access code before anything else. It can also be served from its own subdomain (for example `studio.daralnajahadv.ae`).
- Customers enter their access code (or open the link they were sent). Each pass allows **3 generations**, shown as remaining count.
- They drop a product photo (or describe one) plus a logo and/or text, choose the placement, scene and shape, add extra instructions, and get a photorealistic print mockup in a few seconds. Failed attempts don't use up a generation.
- Their mockups stay in a personal gallery for download. When the pass runs out, they're invited to message the shop on WhatsApp.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        Site["Public site<br/>(React Server + Client Components)"]
        Admin["Admin dashboard<br/>(Client Components)"]
        Studio["/studio<br/>Mockup Studio UI"]
    end

    subgraph Vercel["Vercel (Next.js 16)"]
        SSR["ISR + Tagged Cache<br/>(catalogCache.js)"]
        Proxy["proxy.js<br/>guards /admin"]
        ApiProxy["/api/admin/* & /api/auth/*<br/>httpOnly cookies + revalidateTag"]
        StudioProxy["/api/studio/*<br/>IP + server key forwarding"]
    end

    subgraph Cloudflare["Cloudflare Edge"]
        Worker["Cloudflare Worker API<br/>(TypeScript)"]
        D1[("Cloudflare D1<br/>(SQLite)")]
        R2[("Cloudflare R2<br/>(WebP media + Edge Cache)")]
        AI["Cloudflare Workers AI<br/>(FLUX.2 image model)"]
    end

    Site -->|cached SSR / ISR| SSR --> Worker
    Site -->|images| R2
    Admin --> Proxy
    Admin --> ApiProxy --> Worker
    Studio --> StudioProxy --> Worker --> AI
    Worker --> D1
    Worker --> R2
```

### How it fits together

1. **Rendering & caching.** Public pages render on the server with Next.js ISR and tagged caching (`unstable_cache` with tag `catalog`). All storefront views share the cached catalogue via `CatalogProvider`.
2. **Instant updates on edit.** Every admin mutation runs through Next.js route handlers under `/api/admin/*`, which forward the authenticated request to the Cloudflare Worker and immediately call `revalidateTag('catalog')` and `revalidatePath(...)` so live edits appear right away without burning free-tier limits.
3. **Cloudflare Worker backend.** A single TypeScript Worker (`cf-worker/`) handles public catalogue reads, staff authentication, admin CRUD, invoicing, R2 media streaming (with Cloudflare Edge Cache), and Mockup Studio generation.
4. **Auth.** Staff sign in with username and password (`PBKDF2` password hashes + `SHA-256` hashed session tokens in D1). Next.js route handlers store sessions in `httpOnly` cookies, and `src/proxy.js` protects `/admin`.
5. **No online pricing.** Products hold only presentation data (name, description, photos, specifications, menu placement). Every enquiry goes to WhatsApp.
6. **Invoices.** Invoices are stored in D1 with totals recomputed server-side on every save. PDFs are generated on demand in the browser with `@react-pdf/renderer`, and WhatsApp sending uses `wa.me` links.
7. **Mockup Studio.** Requests pass through `/api/studio/*` with visitor IP and a server-only key. The Worker enforces per-pass and daily limits, calls Cloudflare Workers AI (`FLUX.2`), saves outputs to R2, and refunds the pass if generation fails.

---

## Tech stack

| Layer | Technology |
|---|---|
| Languages | **JavaScript** (frontend, React/JSX), **TypeScript** (Cloudflare Worker backend), **CSS** |
| Framework | **Next.js 16** (App Router, Server Components, ISR, route handlers, Turbopack) |
| UI | **React 19**, hand-written CSS with design tokens (no UI framework), inline SVG illustrations |
| Fonts | Bricolage Grotesque (display) and Inter Tight (body) via `next/font` |
| Backend API | **Cloudflare Workers** (TypeScript) |
| Database | **Cloudflare D1** (SQLite with parameterized prepared statements) |
| Media storage | **Cloudflare R2** (WebP images served with immutable edge caching) |
| Authentication | Custom **PBKDF2 + SHA-256 session tokens** in D1 with `httpOnly` cookies (no public sign-up) |
| PDF generation | `@react-pdf/renderer` (in the browser, loaded on demand) |
| AI image generation | **Cloudflare Workers AI** (FLUX.2 / FLUX models) |
| Messaging | WhatsApp click-to-chat links (`wa.me`) |
| Hosting | **Vercel** (Next.js frontend), **Cloudflare** (Workers, D1, R2, AI) |
| Analytics | Vercel Analytics and Speed Insights |
| Code quality | ESLint (Next.js core-web-vitals rules), TypeScript type checking |
| Source control | Git and GitHub; pushing to `main` deploys the frontend automatically |

---

## Data model

```mermaid
erDiagram
    categories ||--o{ groups : contains
    groups ||--o{ product_groups : lists
    products ||--o{ product_groups : "appears in"
    products ||--o{ products : "sub-types (parent_id)"
    users ||--o{ sessions : authenticates
    users ||--o{ invoices : creates
    users ||--o{ studio_passes : issues
    studio_passes ||--o{ mockups : "generated with"

    categories { string id string slug string name string color int is_active int sort_order }
    groups { string id string category_id string name int sort_order }
    products { string id string slug string name string description string image_keys string specs int is_active int is_featured string parent_id }
    product_groups { string id string product_id string group_id int is_primary int sort_order }
    studio_passes { string id string label string code int used int max_uses int is_active }
    invoices { string id string number string status string customer_json string items_json real total }
    mockups { string id string pass_id string image_key string object_label string text string model }
```

- A product can appear in **several menu groups** (`product_groups`). One placement is the **primary** one, which sets its breadcrumb and accent colour.
- Sub-types (such as specific paper sizes or templates) reference their parent product via `parent_id`.
- Empty groups or inactive categories are omitted automatically from public responses.
- `counters` holds the per-year invoice sequence, `invoice_settings` holds company invoice details, and `sign_in_guards` tracks brute-force lockouts.

The full SQL schema is in [`cf-worker/schema.sql`](cf-worker/schema.sql).

---

## Security

- **No public sign-up.** Staff accounts can only be created by an existing admin (Team page) or via an internal bootstrap endpoint protected by a server-only secret. Deleting an account revokes active sessions immediately.
- **Server-side authorization.** Every `/admin/*` endpoint verifies a valid admin bearer token (`requireAdmin`) plus a shared server-to-server `x-api-secret` header so browsers never call privileged Worker routes directly.
- **Brute-force protection.** Password attempts are rate-limited and locked out via `sign_in_guards` in D1, and error messages never reveal which usernames exist.
- **SQL injection protection.** Every D1 query uses strictly parameterized `.prepare(...).bind(...)` statements — user input is never interpolated into SQL.
- **Mockup Studio protection.** Access codes are verified only through `/api/studio/session` with visitor IP and a server-only key, hashed session tokens (`SHA-256`), expiry enforcement, and transactional usage accounting.
- **Content Security Policy.** Strict CSP headers on the public site, separate policy for admin PDF rendering, plus `frame-ancestors 'none'`, `nosniff`, and strict referrer policy.
- **Uploads.** Image uploads are validated by content type and size, converted/stored in R2, and orphaned images are cleaned up when replaced or deleted.
- **Secrets hygiene.** API keys, Worker secrets, and admin credentials live exclusively in Cloudflare Worker secrets and Vercel environment variables. `.env*` files are git-ignored and never committed.

---

## Performance

- **ISR + tagged caching.** Public catalogue and product pages are cached on Vercel and revalidated only when an admin edits data, keeping Worker and D1 reads minimal even under high traffic.
- **Edge-cached WebP media.** Product and category images are optimized to WebP and served from Cloudflare R2 with `Cache-Control: public, max-age=31536000, immutable` and Cloudflare Edge Cache.
- **Zero-waste prefetching.** Large product grids keep `prefetch={false}` and use throttled intent prefetching (180ms hover pause or pointerdown, deduplicated and capped per session) paired with an instant navigation preloader.
- **On-demand heavy bundles.** `@react-pdf/renderer` is lazy-loaded only when staff generate an invoice PDF.
- **Adaptive motion.** Animations run on CSS and `requestAnimationFrame`, pause off-screen, and automatically scale down on low-end devices, data saver, or `prefers-reduced-motion`.

---

## Project structure

```
.
├── cf-worker/                 Cloudflare Worker backend (TypeScript)
│   ├── src/
│   │   ├── index.ts           Router, security middleware, CORS & internal endpoints
│   │   ├── catalog.ts         Public catalogue, product and category endpoints
│   │   ├── admin.ts           Staff CRUD for categories, groups, products & specs
│   │   ├── authRoutes.ts      Sign-in, sign-out, session & password management
│   │   ├── invoices.ts        Invoicing & invoice settings
│   │   ├── studio.ts          Mockup Studio passes, generation & gallery
│   │   ├── media.ts           R2 media upload & edge-cached streaming
│   │   └── crypto.ts, utils.ts Password hashing, token helpers & input validation
│   ├── schema.sql             Cloudflare D1 SQLite schema
│   ├── wrangler.jsonc         Worker, D1, R2 and AI bindings
│   └── scripts/               Seeding & AI photo maintenance scripts
├── design/brand/              Original logo artwork
└── web/                       Next.js frontend (Vercel root directory)
    ├── src/
    │   ├── app/(site)/        Public pages: home, catalogue, product, exhibitions, woven labels, studio, contact
    │   ├── app/admin/         Admin dashboard pages
    │   ├── app/api/           Next.js proxy routes (/api/admin, /api/auth, /api/studio)
    │   ├── components/        Site UI (Header, Hero, PromoBannerSlider, HomeLive, IntentLink, NavigationPreloader…)
    │   ├── components/admin/  Admin editors, specification manager, invoice PDF & shell
    │   ├── components/studio/ Mockup Studio UI
    │   ├── lib/               Server cache (catalogCache.js), Worker client (cfApi.js), search & helpers
    │   ├── data/              Business info, exhibitions gallery & pairings
    │   └── proxy.js           Guards /admin routes
    ├── public/                Static assets, logos, exhibition photos & fonts
    ├── next.config.mjs        Security headers and image configuration
    └── eslint.config.mjs      Lint rules
```

---

## Getting started

**Requirements:** Node.js 22 or newer, and a free [Cloudflare](https://cloudflare.com) account.

### 1. Run the Cloudflare Worker locally

```bash
cd cf-worker
npm install
npx wrangler d1 execute <your-d1-db-name> --local --file=schema.sql
npx wrangler dev
```

### 2. Run the Next.js frontend locally

```bash
cd web
npm install
cp .env.example .env.local
npm run dev
```

Configure `web/.env.local` with your local/remote Worker URL and shared secrets (never commit `.env.local`):

| Variable | Purpose |
|---|---|
| `CF_API_URL` | Base URL of your Cloudflare Worker API |
| `CF_API_SECRET` | Shared server-to-server secret between Next.js and the Worker |
| `NEXT_PUBLIC_SITE_URL` | Canonical public URL of the website |
| `STUDIO_SERVER_KEY` | Shared secret for Mockup Studio session requests |

Sign in to the dashboard at `http://localhost:3000/admin`.

---

## Scripts

Run frontend scripts from `web/`:

| Command | What it does |
|---|---|
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |

Run backend scripts from `cf-worker/`:

| Command | What it does |
|---|---|
| `npx wrangler dev` | Run the Cloudflare Worker locally with local D1/R2 |
| `npx wrangler deploy` | Deploy the Cloudflare Worker |
| `npx tsc --noEmit` | Type-check the Worker backend |

---

## Deployment

- **Frontend (Vercel):** Pushing to `main` deploys automatically on **Vercel** (Root Directory `web`). Configure `CF_API_URL`, `CF_API_SECRET`, `NEXT_PUBLIC_SITE_URL`, and `STUDIO_SERVER_KEY` in Vercel project settings.
- **Backend (Cloudflare):** Deploy `cf-worker/` with `npx wrangler deploy`, apply schema changes with `npx wrangler d1 execute <db-name> --remote --file=schema.sql`, and store secrets (`CF_API_SECRET`, `STUDIO_SERVER_KEY`) via `npx wrangler secret put`.

---

## Credits

Designed & built by **[PEERBROS](https://www.peerbros.com) x [Themeszoo](https://www.themeszoo.com)**.
