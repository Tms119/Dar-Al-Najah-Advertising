import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const esbuild = require(path.resolve("cf-worker/node_modules/esbuild/lib/main.js"));
const sharp = require(path.resolve("web/node_modules/sharp"));

function loadEnvLocal(file) {
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[m[1]] = val;
  }
  return out;
}

const env = loadEnvLocal("web/.env.local");
const API_URL = env.CF_API_URL;
const API_SECRET = env.CF_API_SECRET;
if (!API_URL || !API_SECRET) {
  throw new Error("Missing CF_API_URL or CF_API_SECRET in web/.env.local");
}

async function workerFetch(pathname, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-api-secret", API_SECRET);
  const res = await fetch(`${API_URL}${pathname}`, { ...init, headers });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} on ${pathname}: ${txt.slice(0, 300)}`);
  }
  return res.json();
}

async function loadSeedModules() {
  const tmpFile = path.resolve("cf-worker/.seed-bundle.mjs");
  const entry = `
    export { CATALOG, DETAILS, slugify } from "${path.resolve("web/convex/seedData.ts").replace(/\\/g, "/")}";
    export { cleanCopy } from "${path.resolve("web/convex/lib/copy.ts").replace(/\\/g, "/")}";
    export { SEEDS } from "${path.resolve("web/convex/lib/seeds/index.ts").replace(/\\/g, "/")}";
    export { EXTRA_PRODUCTS } from "${path.resolve("web/convex/lib/seeds/extraProducts.ts").replace(/\\/g, "/")}";
    export { CATEGORY_ORDER, LINKED_CATEGORIES } from "${path.resolve("web/convex/lib/seeds/linkedCategories.ts").replace(/\\/g, "/")}";
    export { ENVELOPE_PARENT_DESC, ENVELOPE_TYPES, envelopeSpecs } from "${path.resolve("web/convex/lib/seeds/envelopes.ts").replace(/\\/g, "/")}";
  `;
  await esbuild.build({
    stdin: { contents: entry, resolveDir: path.resolve("web/convex"), loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: tmpFile,
  });
  const mod = await import(pathToFileURL(tmpFile).href);
  fs.unlinkSync(tmpFile);
  return mod;
}

const RANGE_ORDERS = {
  flyers: ["a4-flyers", "a5-flyers", "a6-flyers", "dl-flyers", "folded-flyers"],
  brochures: [
    "a3-size-single-or-double-side-brochures",
    "single-fold-a4-size-landscape-brochures",
    "a4-folded-to-a5",
    "single-fold-brochures",
    "tri-fold-brochures",
    "gate-fold-brochures",
  ],
};

const SPEC_SIZE_ORDERS = {
  envelope: ["A4 Size (Envelope-03)", "A5 Size (Envelope-07)", "DL Size (Envelope-011)"],
  "invoice-book": ["A4, A5, A6, DL"],
  "ready-made-paper-bags": [
    "30 x 39 x 10 cm (A3)",
    "25 x 31 x 9 cm (A4)",
    "20 x 25 x 9 cm (A5)",
    "14 x 18 x 7 cm (A6)",
    "12 x 14 x 6 cm (A7)",
  ],
};

const UA = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36";

async function downloadAndUploadImages(urls) {
  const cacheFile = path.resolve("cf-worker/.seed-url-cache.json");
  const cached = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : {};
  const unique = [...new Set(urls.filter((u) => typeof u === "string" && /^https?:\/\//.test(u)))];
  const urlToKey = new Map();
  const failed = [];
  let idx = 0;

  async function worker() {
    while (idx < unique.length) {
      const i = idx++;
      const url = unique[i];
      if (cached[url]) {
        urlToKey.set(url, cached[url]);
        continue;
      }
      const key = `seed/${crypto.createHash("sha256").update(url).digest("hex").slice(0, 20)}.webp`;
      try {
        const head = await fetch(`${API_URL}/media/${key}`, { method: "GET" });
        if (head.ok && head.headers.get("content-type")?.startsWith("image/")) {
          await head.arrayBuffer();
          urlToKey.set(url, key);
          cached[url] = key;
          continue;
        }
      } catch {}

      try {
        const res = await fetch(url, { headers: { "User-Agent": UA } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const ct = (res.headers.get("content-type") ?? "").toLowerCase();
        if (!ct.startsWith("image/")) {
          continue;
        }
        const raw = Buffer.from(await res.arrayBuffer());
        const webp = await sharp(raw)
          .rotate()
          .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();

        const putRes = await fetch(`${API_URL}/internal/media/${encodeURIComponent(key)}`, {
          method: "PUT",
          headers: { "x-api-secret": API_SECRET, "content-type": "image/webp" },
          body: webp,
        });
        if (!putRes.ok) throw new Error(`Upload HTTP ${putRes.status}`);
        urlToKey.set(url, key);
        cached[url] = key;
      } catch (e) {
        failed.push(`${url.slice(0, 80)}: ${e instanceof Error ? e.message : String(e)}`);
      }
      if ((i + 1) % 30 === 0 || i + 1 === unique.length) {
        console.log(`Media processed: ${i + 1}/${unique.length} (ok=${urlToKey.size}, failed=${failed.length})`);
      }
    }
  }

  await Promise.all(Array.from({ length: 16 }, () => worker()));
  fs.writeFileSync(cacheFile, JSON.stringify(cached, null, 2));
  return { urlToKey, failed };
}

async function main() {
  console.log("Loading TS seed modules...");
  const { CATALOG, DETAILS, slugify, cleanCopy, SEEDS, EXTRA_PRODUCTS, CATEGORY_ORDER, LINKED_CATEGORIES, ENVELOPE_PARENT_DESC, ENVELOPE_TYPES, envelopeSpecs } = await loadSeedModules();
  const photos = JSON.parse(fs.readFileSync("web/scripts/catalog-details/photos.json", "utf8"));
  const detailsJson = JSON.parse(fs.readFileSync("web/scripts/catalog-details/details.json", "utf8"));
  const vehicleJson = JSON.parse(fs.readFileSync("web/scripts/catalog-details/vehicle.json", "utf8"));

  const allUrls = [];
  for (const it of photos.items) {
    for (const u of it.images ?? []) allUrls.push(u);
    for (const v of it.variants ?? []) allUrls.push(v.url);
  }
  for (const e of ENVELOPE_TYPES) allUrls.push(e.imageUrl);

  console.log(`Syncing ${new Set(allUrls).size} unique media URLs to R2...`);
  const { urlToKey, failed } = await downloadAndUploadImages(allUrls);
  if (failed.length) {
    console.log("Some optional media failed (continuing):", failed.slice(0, 5));
  }

  const now = Date.now();
  const categories = new Map(); // id -> row
  const catBySlug = new Map();
  const groups = new Map(); // id -> row
  const products = new Map(); // id -> row
  const prodBySlug = new Map();
  const links = []; // { id, productId, groupId, isPrimary, sortOrder }

  let productOrder = 0;

  function insertCategory(cat, sortOrder) {
    const slug = cat.slug ?? cat.id;
    const id = `cat_${slug}`;
    const row = {
      id,
      slug,
      name: cat.name,
      shortName: cat.short ?? cat.shortName,
      tagline: cleanCopy(cat.tagline),
      color: cat.color,
      tint: cat.tint,
      heroShape: cat.hero ?? cat.heroShape,
      imageKey: null,
      sortOrder,
      isActive: 1,
    };
    categories.set(id, row);
    catBySlug.set(slug, row);
    return row;
  }

  function insertGroup(categoryId, name, sortOrder) {
    const id = `grp_${categoryId}_${slugify(name)}`;
    const row = { id, categoryId, name, sortOrder };
    groups.set(id, row);
    return row;
  }

  function ensureProduct({ slug, name, description, badge = null, mockupShape, isFeatured = 0, specs = [], features = [], variants = [], rangeIds = [], parentId = null, rangeGroup = null }) {
    const existing = prodBySlug.get(slug);
    if (existing) return existing;
    const id = `prod_${slug}`;
    const row = {
      id,
      slug,
      name,
      description: cleanCopy(description),
      badge,
      mockupShape,
      imageKeys: [],
      isFeatured,
      isActive: 1,
      sortOrder: parentId ? prodBySlug.get(parentId)?.sortOrder ?? productOrder : productOrder++,
      specs,
      features,
      variants,
      rangeIds,
      parentId,
      rangeGroup,
      createdAt: now,
    };
    products.set(id, row);
    prodBySlug.set(slug, row);
    return row;
  }

  // 1. Starter CATALOG
  for (const [ci, cat] of CATALOG.entries()) {
    const catRow = insertCategory(cat, ci);
    for (const [gi, group] of cat.groups.entries()) {
      const grpRow = insertGroup(catRow.id, group.name, gi);
      for (const [pi, [name, shape]] of group.items.entries()) {
        const slug = slugify(name);
        const already = prodBySlug.has(slug);
        const d = DETAILS[slug];
        const prod = ensureProduct({
          slug,
          name,
          description: d?.desc ?? `Custom ${name.toLowerCase()} produced in our own studio at Dar Al Najah. Send your artwork or let our designers create it, and we handle print, finishing and delivery across the UAE.`,
          badge: d?.badge ?? null,
          mockupShape: shape,
          isFeatured: d ? 1 : 0,
        });
        links.push({ id: `pg_${grpRow.id}_${prod.id}`, productId: prod.id, groupId: grpRow.id, isPrimary: already ? 0 : 1, sortOrder: pi });
      }
    }
  }

  // 2. SEEDS (woven-labels, stickers)
  for (const slug of ["woven-labels", "stickers"]) {
    const seed = SEEDS[slug];
    const catRow = insertCategory(seed.category, categories.size);
    for (const [gi, g] of seed.groups.entries()) {
      const grpRow = insertGroup(catRow.id, g.name, gi);
      for (const [pi, item] of g.items.entries()) {
        const pSlug = slugify(item.name);
        const already = prodBySlug.has(pSlug);
        const prod = ensureProduct({
          slug: pSlug,
          name: item.name,
          description: item.desc,
          badge: item.badge ?? null,
          mockupShape: seed.shape,
          isFeatured: 0,
        });
        links.push({ id: `pg_${grpRow.id}_${prod.id}`, productId: prod.id, groupId: grpRow.id, isPrimary: already ? 0 : 1, sortOrder: pi });
      }
    }
  }

  // 3. details.json
  for (const { slug, details } of detailsJson.items) {
    const p = prodBySlug.get(slug);
    if (!p) continue;
    p.specs = details.specs ?? [];
    p.features = details.features ?? [];
    p.variants = (details.variants ?? []).map((x) => ({ ...x, imageKey: null }));
  }

  // 4. vehicle.json
  {
    const catRow = catBySlug.get(vehicleJson.category.slug) ?? insertCategory(vehicleJson.category, categories.size);
    for (const [gi, g] of vehicleJson.groups.entries()) {
      const grpRow = insertGroup(catRow.id, g.name, gi);
      for (const [pi, item] of g.items.entries()) {
        const existing = prodBySlug.get(item.slug);
        const p = existing ?? ensureProduct({
          slug: item.slug,
          name: item.name,
          description: item.description,
          mockupShape: item.mockupShape,
          specs: item.details?.specs ?? [],
          features: item.details?.features ?? [],
          variants: (item.details?.variants ?? []).map((x) => ({ ...x, imageKey: null })),
        });
        if (!links.some((l) => l.groupId === grpRow.id && l.productId === p.id)) {
          const hasPrimary = links.some((l) => l.productId === p.id && l.isPrimary === 1);
          links.push({ id: `pg_${grpRow.id}_${p.id}`, productId: p.id, groupId: grpRow.id, isPrimary: hasPrimary ? 0 : 1, sortOrder: pi });
        }
      }
    }
  }

  // 5. EXTRA_PRODUCTS
  for (const item of EXTRA_PRODUCTS) {
    const catRow = catBySlug.get(item.category);
    const slug = slugify(item.name);
    if (!catRow || prodBySlug.has(slug)) continue;
    let grpRow = [...groups.values()].find((g) => g.categoryId === catRow.id && g.name === item.group);
    if (!grpRow) {
      const count = [...groups.values()].filter((g) => g.categoryId === catRow.id).length;
      grpRow = insertGroup(catRow.id, item.group, count);
    }
    const prod = ensureProduct({
      slug,
      name: item.name,
      description: item.desc,
      mockupShape: item.shape,
    });
    const grpLinks = links.filter((l) => l.groupId === grpRow.id);
    links.push({ id: `pg_${grpRow.id}_${prod.id}`, productId: prod.id, groupId: grpRow.id, isPrimary: 1, sortOrder: grpLinks.length });
  }

  // 6. Attach photos.json
  for (const it of photos.items) {
    const p = prodBySlug.get(it.slug);
    if (!p) continue;
    for (const v of it.variants ?? []) {
      const key = urlToKey.get(v.url);
      if (!key) continue;
      const target = p.variants.find((x) => x.name === v.name);
      if (target) target.imageKey = key;
    }
    const keys = (it.images ?? []).map((u) => urlToKey.get(u)).filter(Boolean);
    if (keys.length) p.imageKeys = keys;
  }

  // 7. ranges:splitTypes
  const mergeSpecs = (first, then) => {
    const seen = new Set(first.map((s) => s.label.toLowerCase()));
    return [...first, ...then.filter((s) => !seen.has(s.label.toLowerCase()))];
  };
  const mergeList = (a, b) => [...new Set([...a, ...b])];

  const families = [...products.values()]
    .filter((p) => p.isActive && !p.parentId && p.variants.length >= 2)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const f of families) {
    const rangeIds = [];
    for (const v of f.variants) {
      let cSlug = slugify(v.name);
      if (cSlug === f.slug) cSlug = `${cSlug}-type`;
      let child = prodBySlug.get(cSlug);
      if (!child) {
        child = ensureProduct({
          slug: cSlug,
          name: v.name,
          description: v.desc?.trim() || f.description,
          mockupShape: f.mockupShape,
          specs: mergeSpecs(v.specs ?? [], f.specs ?? []),
          features: mergeList(v.features ?? [], f.features ?? []),
          parentId: f.id,
          rangeGroup: v.group ?? "",
        });
        child.sortOrder = f.sortOrder;
        if (v.imageKey) child.imageKeys = [v.imageKey];
      }
      if (!rangeIds.includes(child.id)) rangeIds.push(child.id);
    }
    f.rangeIds = rangeIds;
    f.variants = [];
    if (!f.imageKeys.length) {
      const firstImg = rangeIds.map((id) => products.get(id)?.imageKeys?.[0]).find(Boolean);
      if (firstImg) f.imageKeys = [firstImg];
    }
  }

  // 8. ENVELOPE_TYPES
  {
    const parent = prodBySlug.get("envelope");
    if (parent) {
      const rangeIds = [];
      for (const item of ENVELOPE_TYPES) {
        const key = urlToKey.get(item.imageUrl);
        let child = prodBySlug.get(item.slug);
        if (!child) {
          child = ensureProduct({
            slug: item.slug,
            name: item.name,
            description: item.desc,
            mockupShape: "envelope",
            specs: envelopeSpecs(item),
            features: item.features,
            parentId: parent.id,
            rangeGroup: item.group,
          });
          child.sortOrder = parent.sortOrder;
          if (key) child.imageKeys = [key];
        } else {
          child.name = item.name;
          child.description = cleanCopy(item.desc);
          child.specs = envelopeSpecs(item);
          child.features = item.features;
          child.parentId = parent.id;
          child.rangeGroup = item.group;
          if (!child.imageKeys.length && key) child.imageKeys = [key];
        }
        rangeIds.push(child.id);
      }
      parent.description = cleanCopy(ENVELOPE_PARENT_DESC);
      parent.variants = [];
      parent.rangeIds = rangeIds;
      if (!parent.imageKeys.length) {
        const firstImg = rangeIds.map((id) => products.get(id)?.imageKeys?.[0]).find(Boolean);
        if (firstImg) parent.imageKeys = [firstImg];
      }
    }
  }

  // 9. LINKED_CATEGORIES & CATEGORY_ORDER
  for (const spec of LINKED_CATEGORIES) {
    const catRow = catBySlug.get(spec.slug) ?? insertCategory(spec, categories.size);
    for (const [gi, gs] of spec.groups.entries()) {
      let grpRow = [...groups.values()].find((g) => g.categoryId === catRow.id && g.name === gs.name);
      if (!grpRow) grpRow = insertGroup(catRow.id, gs.name, gi);
      for (const [pi, pSlug] of gs.products.entries()) {
        const p = prodBySlug.get(pSlug);
        if (!p) continue;
        if (!links.some((l) => l.groupId === grpRow.id && l.productId === p.id)) {
          links.push({ id: `pg_${grpRow.id}_${p.id}`, productId: p.id, groupId: grpRow.id, isPrimary: 0, sortOrder: pi });
        }
      }
    }
  }

  {
    const rank = (slug) => {
      const i = CATEGORY_ORDER.indexOf(slug);
      return i === -1 ? CATEGORY_ORDER.length : i;
    };
    const sorted = [...categories.values()].sort((a, b) => rank(a.slug) - rank(b.slug) || a.sortOrder - b.sortOrder);
    sorted.forEach((c, i) => { c.sortOrder = i; });
  }

  // 10. cleanupFlyersAndOrder (remove leaflet, order flyers & specs)
  const leaflet = prodBySlug.get("leaflet");
  if (leaflet) {
    products.delete(leaflet.id);
    prodBySlug.delete("leaflet");
    for (let i = links.length - 1; i >= 0; i--) {
      if (links[i].productId === leaflet.id) links.splice(i, 1);
    }
  }
  for (const [slug, orderedSlugs] of Object.entries(RANGE_ORDERS)) {
    const p = prodBySlug.get(slug);
    if (!p?.rangeIds?.length) continue;
    const rank = new Map(orderedSlugs.map((s, i) => [s, i]));
    p.rangeIds.sort((a, b) => (rank.get(products.get(a)?.slug ?? "") ?? 999) - (rank.get(products.get(b)?.slug ?? "") ?? 999));
  }
  for (const [slug, values] of Object.entries(SPEC_SIZE_ORDERS)) {
    const p = prodBySlug.get(slug);
    if (!p?.specs?.length) continue;
    p.specs = p.specs.map((s) => (/size/i.test(s.label) ? { ...s, values } : s));
  }

  // Fallback covers for categories and remaining variant parents
  for (const p of products.values()) {
    if (!p.imageKeys.length && p.variants.length) {
      const k = p.variants.find((v) => v.imageKey)?.imageKey;
      if (k) p.imageKeys = [k];
    }
  }
  for (const c of categories.values()) {
    if (c.imageKey) continue;
    const cGroups = [...groups.values()].filter((g) => g.categoryId === c.id).sort((a, b) => a.sortOrder - b.sortOrder);
    for (const g of cGroups) {
      const gLinks = links.filter((l) => l.groupId === g.id).sort((a, b) => a.sortOrder - b.sortOrder);
      const foundImg = gLinks.map((l) => products.get(l.productId)?.imageKeys?.[0]).find(Boolean);
      if (foundImg) { c.imageKey = foundImg; break; }
    }
  }

  // Prepare D1 batch statements
  const statements = [
    { sql: "DELETE FROM product_groups", params: [] },
    { sql: "DELETE FROM groups", params: [] },
    { sql: "DELETE FROM products", params: [] },
    { sql: "DELETE FROM categories", params: [] },
    {
      sql: `INSERT OR IGNORE INTO invoice_settings (id, company_name, address, phone, email, trn, bank_details, terms, default_due_days)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        "Dar Al Najah Advertising",
        "Shop No. 10, Nakheel Plaza, Deira, Dubai, United Arab Emirates",
        "+971 50 676 2586",
        "",
        "",
        "",
        "Payment due within 7 days. Thank you for your business.",
        7,
      ],
    },
  ];

  for (const c of categories.values()) {
    statements.push({
      sql: `INSERT INTO categories (id, slug, name, short_name, tagline, color, tint, hero_shape, image_key, sort_order, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [c.id, c.slug, c.name, c.shortName, c.tagline, c.color, c.tint, c.heroShape, c.imageKey, c.sortOrder, c.isActive],
    });
  }
  for (const g of groups.values()) {
    statements.push({
      sql: `INSERT INTO groups (id, category_id, name, sort_order) VALUES (?, ?, ?, ?)`,
      params: [g.id, g.categoryId, g.name, g.sortOrder],
    });
  }
  for (const p of products.values()) {
    statements.push({
      sql: `INSERT INTO products (
              id, slug, name, description, badge, mockup_shape, image_keys,
              is_featured, is_active, sort_order, specs, features, variants, range_ids, parent_id, range_group, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        p.id,
        p.slug,
        p.name,
        p.description,
        p.badge,
        p.mockupShape,
        JSON.stringify(p.imageKeys),
        p.isFeatured,
        p.isActive,
        p.sortOrder,
        JSON.stringify(p.specs),
        JSON.stringify(p.features),
        JSON.stringify(p.variants),
        JSON.stringify(p.rangeIds),
        p.parentId,
        p.rangeGroup,
        p.createdAt,
      ],
    });
  }
  const dedupedLinks = [...new Map(links.map((l) => [l.id, l])).values()];
  for (const l of dedupedLinks) {
    statements.push({
      sql: `INSERT OR REPLACE INTO product_groups (id, product_id, group_id, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)`,
      params: [l.id, l.productId, l.groupId, l.isPrimary, l.sortOrder],
    });
  }

  for (const s of statements) {
    s.params = s.params.map((x) => (x === undefined ? null : x));
  }

  console.log(`Sending ${statements.length} SQL statements in batches of 40...`);
  for (let i = 0; i < statements.length; i += 40) {
    const batch = statements.slice(i, i + 40);
    try {
      await workerFetch("/internal/seed-batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ statements: batch }),
      });
    } catch (err) {
      console.error("Batch failed at offset", i, "testing individually...");
      for (let j = 0; j < batch.length; j++) {
        try {
          await workerFetch("/internal/seed-batch", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ statements: [batch[j]] }),
          });
        } catch (e2) {
          console.error("Failing statement", i + j, batch[j].sql, JSON.stringify(batch[j].params));
          throw e2;
        }
      }
      throw err;
    }
  }

  if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD) {
    const boot = await workerFetch("/internal/bootstrap-admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD }),
    });
    console.log("Admin user bootstrapped:", boot.ok, "updated=", boot.updated);
  }

  // Verify live public API
  const catRes = await fetch(`${API_URL}/public/catalog`).then((r) => r.json());
  const flyersRes = await fetch(`${API_URL}/public/product/flyers`).then((r) => r.json());
  const envRes = await fetch(`${API_URL}/public/product/envelope`).then((r) => r.json());
  console.log("Seed complete!", {
    categories: catRes.categories?.length,
    products: catRes.products?.length,
    subTypes: catRes.types?.length,
    flyersRange: flyersRes?.range?.map((r) => r.slug),
    envelopeRangeCount: envRes?.range?.length,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
