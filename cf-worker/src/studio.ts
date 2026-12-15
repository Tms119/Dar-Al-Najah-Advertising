import { checkRateLimit, randomToken, requireAdmin, requireApiSecret, sha256Hex } from "./crypto";
import { HttpError, json, mediaUrl } from "./utils";

const GENERATIONS_PER_PASS = 3;
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_LENGTH = 10;
const SESSION_DAYS = 30;
const MAX_INPUT_BYTES = 1_500_000;
const DEFAULT_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";

const PLACEMENTS: Record<string, string> = {
  auto: "on the most natural print area of the product",
  front: "centred on the front of the product",
  chest: "small on the left chest area",
  back: "large on the back of the product",
  wrap: "large, wrapping around the product as an all over print",
};
const STYLES: Record<string, string> = {
  studio: "Clean professional studio product photo on a soft light grey background with gentle shadows",
  lifestyle: "Lifestyle photo of the product in use in a modern bright setting with natural daylight",
  flatlay: "Top down flat lay photo of the product on a clean neutral surface with soft even light",
};
const ASPECTS: Record<string, [number, number]> = {
  square: [1024, 1024],
  portrait: [768, 1024],
  landscape: [1024, 768],
};

const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 32);
const formatCode = (code: string) => code.replace(/(.{4})(.{4})(.*)/, "$1-$2-$3");
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

function newCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

function sniffType(bytes: Uint8Array) {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return "image/png";
}

function fromBase64(b64: string) {
  const bin = atob(b64.replace(/^data:[^,]+,/, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

type DbPass = { id: string; label: string; code: string; used: number; gen_limit: number; is_active: number; created_at: number };

async function passBySession(db: D1Database, token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const hash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT s.id AS sessionId, s.expires_at AS expiresAt, p.*
       FROM studio_sessions s
       JOIN studio_passes p ON p.id = s.pass_id
       WHERE s.token_hash = ? AND p.is_active = 1
       LIMIT 1`,
    )
    .bind(hash)
    .first<DbPass & { sessionId: string; expiresAt: number }>();
  if (!row || row.expiresAt <= Date.now()) return null;
  return row;
}

function buildPrompt(a: {
  hasObject: boolean;
  objectText: string;
  hasLogo: boolean;
  text: string;
  placement: string;
  style: string;
  extra: string;
}) {
  let n = 0;
  const logoRef = a.hasLogo ? `the logo from image ${++n}` : "";
  const objectRef = a.hasObject ? `the product shown in image ${++n}` : `a ${a.objectText}`;
  const print = [logoRef, a.text ? `the text "${a.text}"` : ""].filter(Boolean).join(" together with ");
  return [
    `${STYLES[a.style]}.`,
    `Product mockup of ${objectRef}.`,
    `Print ${print} ${PLACEMENTS[a.placement]}, as a realistic high quality print that follows the surface shape, fabric folds and lighting.`,
    a.hasLogo ? "Reproduce the logo exactly: same shapes, colours and proportions, do not redraw or change it." : "",
    a.text ? `Spell the text exactly as "${a.text}" in a clean bold typeface.` : "",
    "Sharp focus, photorealistic, high detail, no watermark, no other text or logos.",
    a.extra ? `Additional direction: ${a.extra}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export async function studioStartSession(request: Request, env: Env) {
  requireApiSecret(request, env);
  const body = (await request.json().catch(() => ({}))) as { ip?: string; code?: string };
  const ipKey = `studio-ip:${clean(body.ip, 64) || "unknown"}`;

  const r1 = await checkRateLimit(env.DB, ipKey, 8, 3600_000);
  if (!r1.ok) return json({ ok: false, reason: "limited", retryAfterMs: r1.retryAfterMs });
  const r2 = await checkRateLimit(env.DB, "studio-global", 600, 3600_000);
  if (!r2.ok) return json({ ok: false, reason: "limited", retryAfterMs: r2.retryAfterMs });

  const code = normalizeCode(typeof body.code === "string" ? body.code : "");
  if (code.length !== CODE_LENGTH) return json({ ok: false, reason: "invalid", retryAfterMs: 0 });

  const pass = await env.DB.prepare("SELECT * FROM studio_passes WHERE code = ? AND is_active = 1 LIMIT 1")
    .bind(code)
    .first<DbPass>();
  if (!pass) return json({ ok: false, reason: "invalid", retryAfterMs: 0 });

  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_DAYS * 86_400_000;

  await env.DB.batch([
    env.DB.prepare("INSERT INTO studio_sessions (id, pass_id, token_hash, expires_at) VALUES (?, ?, ?, ?)")
      .bind(crypto.randomUUID(), pass.id, tokenHash, expiresAt),
    env.DB.prepare("DELETE FROM studio_sessions WHERE pass_id = ? AND expires_at < ?").bind(pass.id, now),
  ]);

  return json({ ok: true, token });
}

export async function studioGetSession(request: Request, env: Env, origin: string) {
  const token = request.headers.get("x-studio-token") ?? "";
  const pass = await passBySession(env.DB, token);
  if (!pass) return json({ pass: null, mockups: [] });

  const rows = await env.DB.prepare("SELECT * FROM mockups WHERE pass_id = ? ORDER BY created_at DESC LIMIT 50")
    .bind(pass.id)
    .all<{
      id: string;
      created_at: number;
      object_label: string;
      text: string;
      had_logo: number;
      aspect: string;
      storage_key: string;
    }>();

  return json({
    pass: {
      label: pass.label,
      used: pass.used,
      limit: pass.gen_limit,
      remaining: Math.max(0, pass.gen_limit - pass.used),
    },
    mockups: rows.results.map((m) => ({
      _id: m.id,
      _creationTime: m.created_at,
      objectLabel: m.object_label,
      text: m.text,
      hadLogo: m.had_logo === 1,
      aspect: m.aspect,
      url: mediaUrl(origin, m.storage_key),
    })),
  });
}

export async function studioEndSession(request: Request, env: Env) {
  const token = request.headers.get("x-studio-token") ?? "";
  if (/^[0-9a-f]{64}$/.test(token)) {
    const hash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM studio_sessions WHERE token_hash = ?").bind(hash).run();
  }
  return json({ ok: true });
}

async function runFluxModel(env: Env, model: string, form: FormData): Promise<Uint8Array> {
  // Serialize FormData via a temporary Request so env.AI multipart receives the exact boundary
  const req = new Request("https://ai.internal/run", { method: "POST", body: form });
  const contentType = req.headers.get("content-type") ?? "multipart/form-data";

  const out: unknown = await (env.AI as unknown as {
    run(m: string, input: unknown): Promise<unknown>;
  }).run(model, {
    multipart: {
      body: req.body,
      contentType,
    },
  });

  if (out instanceof Response) {
    const ab = await out.arrayBuffer();
    return new Uint8Array(ab);
  }
  if (out instanceof ReadableStream) {
    const ab = await new Response(out).arrayBuffer();
    return new Uint8Array(ab);
  }
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  if (out instanceof Uint8Array) return out;
  if (out && typeof out === "object" && "image" in out && typeof (out as { image: unknown }).image === "string") {
    return fromBase64((out as { image: string }).image);
  }
  throw new HttpError(500, "The image service returned no image. Please try again.");
}

export async function studioGenerate(request: Request, env: Env, origin: string) {
  const formIn = await request.formData();
  const token = String(formIn.get("token") ?? "");
  const pass = await passBySession(env.DB, token);
  if (!pass) throw new HttpError(401, "Your studio session has ended. Please enter your access code again.");

  const objectFile = formIn.get("objectImage") as File | null;
  const logoFile = formIn.get("logoImage") as File | null;
  const objectText = clean(formIn.get("objectText"), 80);
  const textVal = clean(formIn.get("text"), 60).replace(/"/g, "'");
  const placement = String(formIn.get("placement") ?? "auto");
  const style = String(formIn.get("style") ?? "studio");
  const aspect = String(formIn.get("aspect") ?? "square");
  const extra = clean(formIn.get("extra"), 400);

  if (!objectFile && !objectText) throw new HttpError(400, "Add a product photo or type the product.");
  if (!logoFile && !textVal) throw new HttpError(400, "Add a logo, some text, or both.");
  if (!PLACEMENTS[placement] || !STYLES[style] || !ASPECTS[aspect]) throw new HttpError(400, "Invalid option.");
  if ((objectFile && objectFile.size > MAX_INPUT_BYTES) || (logoFile && logoFile.size > MAX_INPUT_BYTES)) {
    throw new HttpError(400, "Image is too large. Please use a smaller file.");
  }

  if (pass.used >= pass.gen_limit) {
    throw new HttpError(400, "You've used all your generations. Message us on WhatsApp if you'd like more.");
  }

  const burst = await checkRateLimit(env.DB, `mockup-pass:${pass.id}`, 10, 3600_000);
  if (!burst.ok) throw new HttpError(429, `Please wait ${Math.ceil(burst.retryAfterMs / 60000)} min before generating again.`);
  const daily = await checkRateLimit(env.DB, "mockup-global", 80, 86_400_000);
  if (!daily.ok) throw new HttpError(429, "The studio is busy today. Please try again tomorrow.");

  await env.DB.prepare("UPDATE studio_passes SET used = used + 1 WHERE id = ?").bind(pass.id).run();

  const [w, h] = ASPECTS[aspect];
  const prompt = buildPrompt({
    hasObject: Boolean(objectFile),
    objectText,
    hasLogo: Boolean(logoFile),
    text: textVal,
    placement,
    style,
    extra,
  });

  const aiForm = new FormData();
  aiForm.append("prompt", prompt);
  aiForm.append("width", String(w));
  aiForm.append("height", String(h));
  let idx = 0;
  if (logoFile) aiForm.append(`input_image_${idx++}`, logoFile, logoFile.name || "logo.png");
  if (objectFile) aiForm.append(`input_image_${idx++}`, objectFile, objectFile.name || "object.jpg");

  let bytes: Uint8Array;
  const model = DEFAULT_MODEL;
  try {
    bytes = await runFluxModel(env, model, aiForm);
  } catch (err) {
    await env.DB.prepare("UPDATE studio_passes SET used = CASE WHEN used > 0 THEN used - 1 ELSE 0 END WHERE id = ?")
      .bind(pass.id)
      .run();
    throw err;
  }

  const contentType = sniffType(bytes);
  const ext = contentType === "image/webp" ? "webp" : contentType === "image/jpeg" ? "jpg" : "png";
  const storageKey = `mockups/${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(storageKey, bytes, { httpMetadata: { contentType } });

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO mockups (id, storage_key, object_label, text, placement, style, aspect, extra, had_logo, model, pass_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      storageKey,
      objectText || "Product photo",
      textVal,
      placement,
      style,
      aspect,
      extra,
      logoFile ? 1 : 0,
      model,
      pass.id,
      Date.now(),
    )
    .run();

  return json({ id, url: mediaUrl(origin, storageKey) });
}

/* ---------- Admin studio endpoints ---------- */

export async function adminStudioData(request: Request, env: Env, origin: string) {
  await requireAdmin(request, env);
  const [passesRes, mockupsRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM studio_passes ORDER BY created_at DESC LIMIT 200").all<DbPass>(),
    env.DB.prepare(
      `SELECT m.*, p.label AS passLabel
       FROM mockups m
       LEFT JOIN studio_passes p ON p.id = m.pass_id
       ORDER BY m.created_at DESC
       LIMIT 60`,
    ).all<{
      id: string;
      created_at: number;
      object_label: string;
      text: string;
      had_logo: number;
      aspect: string;
      storage_key: string;
      passLabel: string | null;
    }>(),
  ]);

  return json({
    connected: Boolean(env.AI),
    passes: passesRes.results.map((p) => ({
      _id: p.id,
      _creationTime: p.created_at,
      label: p.label,
      code: formatCode(p.code),
      used: p.used,
      limit: p.gen_limit,
      isActive: p.is_active === 1,
    })),
    gallery: mockupsRes.results.map((m) => ({
      _id: m.id,
      _creationTime: m.created_at,
      objectLabel: m.object_label,
      text: m.text,
      hadLogo: m.had_logo === 1,
      aspect: m.aspect,
      passLabel: m.passLabel ?? "Deleted pass",
      url: mediaUrl(origin, m.storage_key),
    })),
  });
}

export async function adminCreatePass(request: Request, env: Env) {
  const me = await requireAdmin(request, env);
  const body = (await request.json().catch(() => ({}))) as { label?: string };
  const name = typeof body.label === "string" ? body.label.trim().slice(0, 80) : "";
  if (!name) throw new HttpError(400, "Add who the pass is for");

  let code = newCode();
  for (let i = 0; i < 5; i++) {
    const hit = await env.DB.prepare("SELECT id FROM studio_passes WHERE code = ?").bind(code).first();
    if (!hit) break;
    code = newCode();
  }
  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO studio_passes (id, label, code, used, gen_limit, is_active, created_by, created_at) VALUES (?, ?, ?, 0, ?, 1, ?, ?)",
  )
    .bind(id, name, code, GENERATIONS_PER_PASS, me.userId, Date.now())
    .run();
  return json({ id, code: formatCode(code) });
}

export async function adminSetPassActive(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const { isActive } = (await request.json().catch(() => ({}))) as { isActive?: boolean };
  const batch: D1PreparedStatement[] = [
    env.DB.prepare("UPDATE studio_passes SET is_active = ? WHERE id = ?").bind(isActive ? 1 : 0, id),
  ];
  if (!isActive) batch.push(env.DB.prepare("DELETE FROM studio_sessions WHERE pass_id = ?").bind(id));
  await env.DB.batch(batch);
  return json({ ok: true });
}

export async function adminResetPass(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  await env.DB.prepare("UPDATE studio_passes SET used = 0 WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

export async function adminDeletePass(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const mockups = await env.DB.prepare("SELECT storage_key FROM mockups WHERE pass_id = ?").bind(id).all<{ storage_key: string }>();
  const keys = mockups.results.map((m) => m.storage_key);
  if (keys.length) await env.MEDIA.delete(keys);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM mockups WHERE pass_id = ?").bind(id),
    env.DB.prepare("DELETE FROM studio_sessions WHERE pass_id = ?").bind(id),
    env.DB.prepare("DELETE FROM studio_passes WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
}

export async function adminDeleteMockup(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const m = await env.DB.prepare("SELECT storage_key FROM mockups WHERE id = ?").bind(id).first<{ storage_key: string }>();
  if (m?.storage_key) await env.MEDIA.delete(m.storage_key);
  await env.DB.prepare("DELETE FROM mockups WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
