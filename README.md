# Dar Al Najah Advertising

**Production storefront, custom CMS, invoicing suite, and AI Mockup Studio** engineered for **Dar Al Najah Advertising** — a full-service commercial printing, signage, embroidery, gifting, and woven-label studio in Dubai, UAE.

Built for zero-friction B2B WhatsApp lead conversion on the storefront and complete day-to-day operations in a staff-only back office — running at edge speed on **Next.js 16 + React 19 (Vercel)** backed by **Cloudflare Workers, D1, R2, and Workers AI**.

**Live production:** [daralnajahadv.ae](https://daralnajahadv.ae)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Edge%20API-3178C6?logo=typescript&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Edge%20Frontend-black?logo=vercel)

---

## Contents

- [Engineering highlights](#engineering-highlights)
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

## Engineering highlights

- **Edge-first full-stack architecture:** Migrated the entire data, media, and AI layer to a custom TypeScript **Cloudflare Worker** backed by **D1 (SQLite)** and **R2** object storage — engineered to handle 10k+ monthly visitors and daily catalogue edits within free-tier compute/egress budgets.
- **ISR + event-driven cache invalidation:** Public catalogue and product pages are statically cached on Vercel and invalidated on demand via Next.js cache tags (`revalidateTag` / `revalidatePath`) the moment staff save an edit — giving near-instant updates with zero client polling.
- **Zero-dependency bespoke design system:** Hand-crafted CSS token system (warm paper base, CMYK accents, fluid `clamp()` typography, viewport-height-aware sticky stacking cards, and an interactive print-press hero proof slider) with automatic reduced-motion / low-end device adaptation.
- **Zero-waste navigation UX:** Large 400+ item grids keep `prefetch={false}` and pair a deduplicated **intent-prefetch link** (hover pause / pointerdown) with a deterministic **navigation preloader** that dismisses only after destination data mounts at `scrollY = 0`.
- **End-to-end operational tooling:** Built a complete staff dashboard covering hierarchical catalogue CRUD, Hero banner curation, per-product editable specifications, UAE 5% VAT invoicing with lazy-loaded browser PDF generation, and quota-enforced AI mockup passes.

---

## Features

### Public storefront

- **Dynamic catalogue (400+ products & sub-types):** Covers Printing Services, Digital & Offset Printing, Woven Labels, Signboard & PVC Sticker, Customised Gift Items, Stickers & Graphics, Exhibition Stands, Fabric Printing, and Vehicle Branding. Navigation, search, category counts, and home showcases are all database-driven.
- **Editorial home experience:** Split hero with an animated print-press **Bestsellers** proof slider (touch/mouse drag, trackpad swipe, and quick-jump tabs), featured product slider, scroll-driven reveal typography, viewport-adaptive sticky category cards, asymmetric spotlight bento grid, Google reviews, and FAQ.
- **Dedicated showcase pages:** Custom Woven Labels showcase (`/woven-labels`) and Exhibition Stands gallery (`/exhibitions`).
- **WhatsApp-first conversion:** Every product page includes gallery thumbnails, customizable specifications, "Often ordered together" recommendations, and pre-filled WhatsApp quote CTAs.
- **Technical SEO & AI discoverability:** Per-route metadata, dynamic `sitemap.xml`, `robots.txt`, generated Open Graph image, `llms.txt`, and JSON-LD structured data (`LocalBusiness`, `Service`, `BreadcrumbList`, `FAQPage`).

### Staff admin dashboard (authenticated)

- **Catalogue & specifications CMS:** Create/edit products and sub-types, reorder WebP galleries in R2 with automatic orphan cleanup, toggle per-row specifications, and manage multi-group menu placements.
- **Hero banner manager:** Search, add, reorder, customize captions, and publish featured products directly to the home page hero press slider.
- **Menu & category organizer:** Create, reorder, and toggle visibility of categories and groups.
- **Invoicing suite:** Catalogue or custom line items, 5% UAE VAT, discounts, sequential yearly numbering, draft/issued/paid/void lifecycle, client-side PDF generation (`@react-pdf/renderer`), and direct WhatsApp dispatch.
- **Mockup Studio pass management:** Issue invite-only passes with usage quotas, inspect generated assets, and revoke access instantly.
- **Team management:** Admin-provisioned staff accounts with immediate session revocation.

### AI Mockup Studio (invite-only)

- Customers unlock the studio with a staff-issued pass, upload a product reference and brand logo/text, choose placement and lighting style, and generate photorealistic print mockups powered by **Cloudflare Workers AI (FLUX)** with automatic quota refund on generation failure.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser"]
        Store["Public Storefront<br/>(RSC + Client Islands)"]
        Admin["Admin Dashboard<br/>(SPA Shell)"]
        Studio["AI Mockup Studio<br/>(Invite-Only)"]
    end

    subgraph Frontend["Vercel (Next.js 16 App Router)"]
        ISR["ISR + Tagged Cache"]
        Guard["Middleware Route Guard"]
        Proxy["Authenticated API Proxy<br/>(httpOnly Cookies + On-Demand Revalidation)"]
    end

    subgraph Edge["Cloudflare Edge"]
        Worker["TypeScript Worker API"]
        D1[("Cloudflare D1<br/>(SQLite)")]
        R2[("Cloudflare R2<br/>(WebP Media + Edge Cache)")]
        AI["Workers AI<br/>(FLUX Image Generation)"]
    end

    Store -->|cached SSR / ISR| ISR --> Worker
    Store -->|immutable WebP| R2
    Admin --> Guard
    Admin --> Proxy --> Worker
    Studio --> Proxy --> Worker --> AI
    Worker --> D1
    Worker --> R2
```

### Key architectural flows

1. **Read path (Storefront):** Server Components fetch the catalogue through a tagged server cache (`catalog`). All storefront UI (header mega-menu, hero slider, search, product grids) consumes one hydrated context (`CatalogProvider`), minimizing edge reads.
2. **Write path (Admin CMS):** Staff edits go through Next.js API route handlers that validate the `httpOnly` session cookie, forward the request over a server-to-server authenticated channel to the Worker, and immediately trigger `revalidateTag` / `revalidatePath` on success.
3. **Media pipeline:** Uploaded images are stored in Cloudflare R2 as optimized WebP assets and streamed through the Worker with immutable edge caching (`Cache-Control: public, max-age=31536000, immutable`). Replaced or deleted assets are garbage-collected automatically.
4. **AI pipeline:** Mockup requests pass through server-side quota enforcement and transactional usage accounting before invoking Cloudflare Workers AI, persisting outputs to R2 for gallery download.

---

## Tech stack

| Layer | Technology |
|---|---|
| Languages | **JavaScript / JSX** (frontend), **TypeScript** (Cloudflare Worker API), **CSS** |
| Frontend framework | **Next.js 16** (App Router, Server Components, ISR, Route Handlers, Turbopack) |
| UI & styling | **React 19**, hand-written CSS design-token system (zero UI framework bloat), inline SVG |
| Typography | Bricolage Grotesque (display) & Inter Tight (body) via `next/font` |
| Edge API | **Cloudflare Workers** (TypeScript) |
| Database | **Cloudflare D1** (SQLite with parameterized prepared statements) |
| Object storage | **Cloudflare R2** (WebP media + Cloudflare Edge Cache) |
| Authentication | Custom **PBKDF2** password hashing + **SHA-256** hashed session tokens in D1 with `httpOnly` cookies |
| PDF engine | `@react-pdf/renderer` (dynamically imported in the browser on demand) |
| Generative AI | **Cloudflare Workers AI** (FLUX image models) |
| Hosting & observability | **Vercel** (frontend, Analytics, Speed Insights), **Cloudflare** (Workers observability & traces) |

---

## Data model

```mermaid
erDiagram
    categories ||--o{ groups : contains
    groups ||--o{ product_groups : lists
    products ||--o{ product_groups : "placed in"
    products ||--o{ products : "sub-types (parent_id)"
    users ||--o{ sessions : authenticates
    users ||--o{ invoices : creates
    users ||--o{ studio_passes : issues
    studio_passes ||--o{ mockups : produces

    categories { string id string slug string name string color int is_active int sort_order }
    groups { string id string category_id string name int sort_order }
    products { string id string slug string name string description string image_keys string specs int is_active int is_featured string parent_id }
    product_groups { string id string product_id string group_id int is_primary int sort_order }
    site_settings { string key string value int updated_at }
    studio_passes { string id string label string code int used int gen_limit int is_active }
    invoices { string id string number string status string customer string items real total }
    mockups { string id string pass_id string storage_key string object_label string model }
```

- **Multi-group placement:** Products can appear in multiple menu groups via `product_groups`, with one primary group defining breadcrumb hierarchy and accent colour.
- **Parent / sub-type hierarchy:** Variants and formats (e.g., paper sizes or templates) link cleanly to a parent range via `parent_id`.
- **Dynamic site configuration:** `site_settings` stores curated storefront configuration (such as the admin-managed Hero banner lineup), while `counters`, `invoice_settings`, and `sign_in_guards` handle invoice sequencing, business details, and login lockouts.

See [`cf-worker/schema.sql`](cf-worker/schema.sql) for the full SQLite schema.

---

## Security

- **Zero public sign-up:** Staff accounts are provisioned exclusively by existing admins; account deletion immediately invalidates active sessions.
- **Defense-in-depth API boundary:** Privileged Worker routes require both a verified session token and a server-to-server shared secret, ensuring browsers only communicate through the Next.js proxy layer.
- **Brute-force mitigation:** Failed login attempts are tracked and rate-limited in D1 with generic error responses that prevent username enumeration.
- **SQL injection immunity:** 100% parameterized prepared statements (`.prepare(...).bind(...)`) across all D1 queries, plus strict server-side input validation and total recalculation on invoices.
- **Hardened HTTP headers:** Strict Content Security Policy (tailored per storefront/admin context), `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, and strict referrer policy.
- **Secrets management:** All credentials, API keys, and signing secrets are injected exclusively via Cloudflare Worker secrets and Vercel environment variables. `.env*` files are git-ignored.

---

## Performance

- **Minimal origin compute:** ISR + tagged cache invalidation means visitor traffic is served from cached renders rather than hitting D1 on every page view.
- **Immutable edge media:** WebP-compressed assets served from R2 with 1-year immutable headers and Cloudflare Edge Cache.
- **Intent-based prefetching:** Product grids avoid eager prefetch storms (`prefetch={false}`), prefetching only after deliberate hover/pointer intent with session deduplication and caps.
- **Code-split heavy dependencies:** Browser PDF generation (`@react-pdf/renderer`) is lazy-loaded only when invoked.
- **Adaptive motion:** Animations run on GPU-composited transforms, pause off-screen, and automatically scale down under `prefers-reduced-motion` or low-end device heuristics.

---

## Project structure

```
.
├── cf-worker/                 Cloudflare Worker backend (TypeScript)
│   ├── src/
│   │   ├── index.ts           HTTP router, auth boundary & CORS
│   │   ├── catalog.ts         Public catalogue, product & category handlers
│   │   ├── admin.ts           Admin CMS CRUD (categories, groups, products, specs, hero banner)
│   │   ├── authRoutes.ts      Staff authentication & session management
│   │   ├── invoices.ts        Invoicing & invoice settings
│   │   ├── studio.ts          AI Mockup Studio pass & generation handlers
│   │   ├── media.ts           R2 media upload & edge-cached delivery
│   │   └── crypto.ts, utils.ts Password hashing, token crypto & validators
│   ├── schema.sql             Cloudflare D1 SQLite schema
│   └── wrangler.jsonc         Worker, D1, R2 & AI binding config
├── design/brand/              Brand logo source artwork
└── web/                       Next.js 16 frontend (Vercel root directory)
    ├── src/
    │   ├── app/(site)/        Public storefront routes (home, catalogue, product, exhibitions, woven labels, studio, contact)
    │   ├── app/admin/         Staff dashboard routes (overview, products, specs, menu, hero banner, invoices, studio, team)
    │   ├── app/api/           Server-side proxy routes & cache revalidation triggers
    │   ├── components/        Storefront UI (Header, Hero, PromoBannerSlider, HomeLive, IntentLink, NavigationPreloader…)
    │   ├── components/admin/  Admin editors, specification manager, browser PDF generator & shell
    │   ├── components/studio/ AI Mockup Studio interface
    │   ├── lib/               Server cache, Worker client, fuzzy search & helpers
    │   └── proxy.js           Edge route protection for staff routes
    ├── public/                Static assets, fonts, logos & exhibition photography
    └── next.config.mjs        Security headers & image settings
```

---

## Getting started

**Prerequisites:** Node.js 22+ and a Cloudflare account (Wrangler CLI).

### 1. Run the Cloudflare Worker locally

```bash
cd cf-worker
npm install
npx wrangler d1 execute <d1-database-name> --local --file=schema.sql
npx wrangler dev
```

### 2. Run the Next.js frontend locally

```bash
cd web
npm install
cp .env.example .env.local   # populate local Worker URL & secrets (never commit .env.local)
npm run dev
```

---

## Scripts

**Frontend (`web/`):**

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js development server (Turbopack) |
| `npm run build` | Build production bundle & static routes |
| `npm run lint` | Run ESLint (Next.js core-web-vitals) |

**Backend (`cf-worker/`):**

| Command | Purpose |
|---|---|
| `npx wrangler dev` | Run Worker locally with local D1 & R2 emulation |
| `npx wrangler deploy` | Deploy Worker to Cloudflare Edge |
| `npx tsc --noEmit` | Type-check TypeScript backend |

---

## Deployment

- **Frontend (Vercel):** Continuous deployment from `main` (Root Directory: `web`). Environment variables and shared secrets are configured in Vercel project settings.
- **Backend (Cloudflare):** Deployed via Wrangler (`cf-worker/`) with D1 migrations applied remotely and all runtime secrets stored via `wrangler secret put`.

---

## Credits

Designed & built by **[PEERBROS](https://www.peerbros.com) x [Themeszoo](https://www.themeszoo.com)**.
