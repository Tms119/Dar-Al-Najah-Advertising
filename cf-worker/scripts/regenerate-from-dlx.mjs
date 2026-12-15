import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadEnvLocal() {
  const raw = fs.readFileSync(path.join(ROOT, "web/.env.local"), "utf8");
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = loadEnvLocal();
const ACCOUNT_ID = process.env.CF_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID;
const AI_TOKEN = process.env.CF_AI_TOKEN || "";
const API_URL = (process.env.CF_API_URL || env.CF_API_URL).replace(/\/$/, "");
const API_SECRET = process.env.CF_API_SECRET || env.CF_API_SECRET;
const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";

if (!ACCOUNT_ID || !AI_TOKEN || !API_URL || !API_SECRET) {
  throw new Error("Missing CF_AI_TOKEN / CF_ACCOUNT_ID / CF_API_URL / CF_API_SECRET");
}

function buildDlxMap() {
  const { items } = JSON.parse(fs.readFileSync(path.join(ROOT, "web/scripts/catalog-details/photos.json"), "utf8"));
  const map = new Map();
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const okUrl = (u) => u && !u.endsWith(".mp4") && !u.includes("youtu") && !u.includes("die-cut-stickers-printing-dubai-2.0g");

  for (const it of items) {
    const first = (it.images || []).find(okUrl) || (it.variants || []).map((v) => v.url).find(okUrl);
    if (first && !map.has(it.slug)) map.set(it.slug, first);
    for (const v of it.variants || []) {
      if (!okUrl(v?.url)) continue;
      const vs = norm(v.name);
      if (vs && !map.has(vs)) map.set(vs, v.url);
    }
  }

  const envRaw = fs.readFileSync(path.join(ROOT, "web/convex/lib/seeds/envelopes.ts"), "utf8");
  for (const m of envRaw.matchAll(/slug:\s*"([^"]+)"[\s\S]*?url:\s*"([^"]+)"/g)) {
    if (!map.has(m[1])) map.set(m[1], m[2]);
  }
  const firstEnvUrl = [...envRaw.matchAll(/url:\s*"([^"]+)"/g)][0]?.[1];
  if (firstEnvUrl && !map.has("envelope")) map.set("envelope", firstEnvUrl);

  // Extra direct product references from dlxprint.com
  const extras = {
    "executive-business-cards": "https://www.dlxprint.com/_next/static/media/laminated-business-cards-printing-dubai.14g7b79vhe25b.webp",
    "table-calendars": "https://www.dlxprint.com/_next/static/media/calendars-printing-dubai.00.sc91xb_g7t.webp",
    "wall-calendars": "https://www.dlxprint.com/_next/static/media/calendars-printing-uae.0zj0i0oaq8qpc.webp",
    "poster-calendars": "https://www.dlxprint.com/_next/static/media/calendar-printing-dubai-template-001-big.0vzwdkf7hsjaq.webp",
    "glow-in-the-dark-floor-signs": "https://www.dlxprint.com/_next/static/media/floor-direction-stickers-printing-dubai.09ed35eqshros.webp",
    "reflective-floor-stickers": "https://www.dlxprint.com/_next/static/media/reflective-pillar-stickers-printing-dubai.144ax~oj2337v.webp",
    "epoxy-stickers": "https://www.dlxprint.com/_next/static/media/epoxy-stickers.0424_i_dtb3pn.webp",
    "stencil-stickers": "https://www.dlxprint.com/_next/static/media/stencil-stickers-dubai.0j.m_ouu6-cfp.webp",
    "die-cut-stickers": "https://www.dlxprint.com/_next/static/media/die-cut-stickers-printing-dubai.0s1g2f6s-v7r5.webp",
    "personalized-paper-bags": "https://www.dlxprint.com/_next/static/media/personalized-paper-bag-dubai.0.v5g-d17c5p2.webp",
  };
  for (const [k, u] of Object.entries(extras)) {
    if (!map.has(k)) map.set(k, u);
  }
  return map;
}

async function fetchRefJpg(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  const raw = Buffer.from(await r.arrayBuffer());
  return sharp(raw).resize(768, 768, { fit: "inside" }).jpeg({ quality: 90 }).toBuffer();
}

async function runImg2Img(name, refJpg, extraNote = "") {
  const p1 = `Commercial printing studio photograph of ${name}, matching the exact product type, print layout, folds, camera angle, and clean commercial photography setup of image 0. Completely erase any DELUXE PRINTING or DLX watermark, corner badge, QR code, URL, phone number, and competitor brand text; replace printed sample text with clean modern unbranded graphic artwork and geometric vectors only. Crisp commercial product lighting.${extraNote}`;
  const p2 = `Clean studio commercial printing product photo of ${name} with the exact product shape, arrangement, and camera framing of image 0. No watermarks, no company logos, no readable text or badges.`;

  for (let attempt = 0; attempt < 3; attempt++) {
    const form = new FormData();
    form.append("prompt", attempt === 0 ? p1 : p2);
    form.append("width", "768");
    form.append("height", "768");
    if (attempt < 2) {
      form.append("input_image_0", new Blob([refJpg], { type: "image/jpeg" }), "ref.jpg");
    }

    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: "Bearer " + AI_TOKEN },
      body: form,
    });
    if (res.ok) {
      const j = await res.json();
      if (!j?.result?.image) throw new Error("Empty image response");
      const raw = Buffer.from(j.result.image, "base64");
      return sharp(raw).resize(800, 800, { fit: "inside" }).webp({ quality: 84 }).toBuffer();
    }
    const txt = await res.text().catch(() => "");
    if (res.status === 400 && /3030|flagged/i.test(txt) && attempt < 2) continue;
    throw new Error(`AI ${res.status}: ${txt.slice(0, 200)}`);
  }
}

async function uploadAndSave(table, slug, key, webpBuf) {
  const up = await fetch(`${API_URL}/internal/media/${key}`, {
    method: "PUT",
    headers: { "x-api-secret": API_SECRET, "Content-Type": "image/webp" },
    body: webpBuf,
  });
  if (!up.ok) throw new Error("Upload " + up.status);
  const stmt =
    table === "categories"
      ? { sql: "UPDATE categories SET image_key = ? WHERE slug = ?", params: [key, slug] }
      : { sql: "UPDATE products SET image_keys = ? WHERE slug = ?", params: [JSON.stringify([key]), slug] };
  const db = await fetch(`${API_URL}/internal/seed-batch`, {
    method: "POST",
    headers: { "x-api-secret": API_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify({ statements: [stmt] }),
  });
  if (!db.ok) throw new Error("DB " + db.status);
}

async function main() {
  const dlx = buildDlxMap();
  const cat = await fetch(`${API_URL}/public/catalog`).then((r) => r.json());

  // 1. Pre-generated verified booklet-v2.png if present
  const bookletScratch = "/Users/sayem/.gemini/antigravity/brain/316fb4c3-f0d1-4602-b871-793ef48d3e41/scratch/booklet-v2.png";
  if (fs.existsSync(bookletScratch)) {
    const webp = await sharp(fs.readFileSync(bookletScratch)).resize(800, 800, { fit: "inside" }).webp({ quality: 84 }).toBuffer();
    await uploadAndSave("products", "booklet", "ai/booklet-v2.webp", webp);
    console.log("PRE-UPLOADED booklet -> ai/booklet-v2.webp");
  }

  const jobs = [];
  const onlyChanged = (url) => url && String(url).includes("/media/ai/") && !String(url).includes("-v2.webp");

  // Priority A: Woven Labels category cover cleanly from stitched shirt neck tag reference
  const wlCat = cat.categories.find((c) => c.id === "woven-labels");
  if (wlCat && onlyChanged(wlCat.image)) {
    jobs.push({
      table: "categories",
      slug: "woven-labels",
      name: "Woven Fabric Clothing Neck Labels",
      refUrl: "https://www.dlxprint.com/_next/static/media/clothing-labels-printing-dubai-03.0mnj-qo-.q_bk.webp",
      key: "ai/cat-woven-labels-v2.webp",
    });
  }

  // Priority B: ONLY main products previously updated to /media/ai/ that have a dlxprint visual reference
  for (const p of cat.products) {
    if (p.id === "booklet" || !onlyChanged(p.image)) continue;
    const refUrl = dlx.get(p.id);
    if (!refUrl) continue;
    jobs.push({ table: "products", slug: p.id, name: p.name, refUrl, key: `ai/${p.id}-v2.webp` });
  }

  // Priority C: ONLY sub-types previously updated to /media/ai/ that have a dlxprint visual reference
  for (const t of cat.types) {
    if (!onlyChanged(t.image)) continue;
    const refUrl = dlx.get(t.id) || dlx.get(t.range);
    if (!refUrl) continue;
    jobs.push({ table: "products", slug: t.id, name: `${t.name} (${t.range.replace(/-/g, " ")})`, refUrl, key: `ai/${t.id}-v2.webp` });
  }

  console.log(`Queued ${jobs.length} reference-guided jobs`);
  let ok = 0, failed = 0, skippedRef = 0, quotaHit = false, idx = 0;

  async function worker() {
    while (!quotaHit) {
      const i = idx++;
      if (i >= jobs.length) return;
      const job = jobs[i];
      try {
        let refJpg = await fetchRefJpg(job.refUrl);
        if (!refJpg && job.table === "products") {
          const catItem = cat.types.find((t) => t.id === job.slug);
          if (catItem && catItem.image?.includes("/seed/")) refJpg = await fetchRefJpg(catItem.image);
        }
        if (!refJpg) { skippedRef++; continue; }
        const webp = await runImg2Img(job.name, refJpg);
        await uploadAndSave(job.table, job.slug, job.key, webp);
        ok++;
        console.log(`[${ok}/${jobs.length}] OK ${job.slug} -> ${job.key} (${webp.byteLength}B)`);
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`FAIL ${job.slug}: ${msg}`);
        if (/429|quota|limit|allowance|exceeded|4006|insufficient/i.test(msg)) {
          quotaHit = true;
          return;
        }
      }
    }
  }

  await Promise.all([worker(), worker(), worker()]);
  console.log(`Done. ok=${ok} failed=${failed} skippedRef=${skippedRef} remaining=${jobs.length - idx} quotaHit=${quotaHit}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
