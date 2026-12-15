import { requireAdmin } from "./crypto";
import { HttpError, json, parseJson, type VariantRow } from "./utils";

const ALLOWED_TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/svg+xml"]);
const EXT_MAP: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/svg+xml": "svg",
};

export async function uploadMedia(request: Request, env: Env) {
  await requireAdmin(request, env);
  const ct = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(ct)) throw new HttpError(400, "Only WebP, JPG, PNG, or SVG images are allowed");

  const lenHeader = Number(request.headers.get("content-length") ?? 0);
  if (lenHeader > 8 * 1024 * 1024) throw new HttpError(400, "Images must be under 8 MB");

  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 8 * 1024 * 1024) {
    throw new HttpError(400, "Image must be between 1 byte and 8 MB");
  }

  const ext = EXT_MAP[ct] ?? "webp";
  const key = `uploads/${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: ct } });
  return json({ id: key });
}

export async function serveMedia(request: Request, env: Env, key: string, ctx: ExecutionContext) {
  const cleanKey = decodeURIComponent(key).replace(/^\/+/, "");
  if (!cleanKey || cleanKey.includes("..")) return new Response("Bad key", { status: 400 });

  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(request.url, { method: "GET" });
  const hit = await cache.match(cacheKey);
  if (hit) {
    return request.method === "HEAD" ? new Response(null, { status: hit.status, headers: hit.headers }) : hit;
  }

  if (request.method === "HEAD") {
    const meta = await env.MEDIA.head(cleanKey);
    if (!meta) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    const h = new Headers();
    h.set("Content-Type", meta.httpMetadata?.contentType ?? "image/webp");
    h.set("Content-Length", String(meta.size));
    h.set("Cache-Control", "public, max-age=31536000, immutable");
    h.set("Access-Control-Allow-Origin", "*");
    return new Response(null, { status: 200, headers: h });
  }

  const obj = await env.MEDIA.get(cleanKey);
  if (!obj) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  const headers = new Headers();
  headers.set("Content-Type", obj.httpMetadata?.contentType ?? "image/webp");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Access-Control-Allow-Origin", "*");

  const body = await obj.arrayBuffer();
  const res = new Response(body, { status: 200, headers });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

/** Deletes R2 keys only once no product, variant, category, or mockup points to them. */
export async function deleteIfUnused(env: Env, keys: Iterable<string | null | undefined>) {
  const wanted = new Set([...keys].filter((x): x is string => Boolean(x && !x.startsWith("http") && !x.startsWith("/"))));
  if (!wanted.size) return 0;

  const [prods, cats, mocks] = await Promise.all([
    env.DB.prepare("SELECT image_keys, variants FROM products").all<{ image_keys: string; variants: string }>(),
    env.DB.prepare("SELECT image_key FROM categories WHERE image_key IS NOT NULL").all<{ image_key: string }>(),
    env.DB.prepare("SELECT storage_key FROM mockups").all<{ storage_key: string }>(),
  ]);

  const used = new Set<string>();
  for (const p of prods.results) {
    for (const k of parseJson<string[]>(p.image_keys, [])) if (wanted.has(k)) used.add(k);
    for (const v of parseJson<VariantRow[]>(p.variants, [])) if (v.imageKey && wanted.has(v.imageKey)) used.add(v.imageKey);
  }
  for (const c of cats.results) if (wanted.has(c.image_key)) used.add(c.image_key);
  for (const m of mocks.results) if (wanted.has(m.storage_key)) used.add(m.storage_key);

  const toDelete = [...wanted].filter((k) => !used.has(k));
  if (toDelete.length) await env.MEDIA.delete(toDelete);
  return toDelete.length;
}
