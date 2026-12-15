import { HttpError } from "./utils";

const ITERATIONS = 100_000;
const SESSION_TTL_MS = 30 * 86_400_000;
const enc = new TextEncoder();

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256Hex(raw: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(raw));
  return toHex(new Uint8Array(buf));
}

export function randomToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/** Constant-time byte comparison to prevent timing side-channels. */
export function sameSecret(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export async function hashPassword(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return `pbkdf2$${ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iter = Number(parts[1]);
  if (!Number.isFinite(iter) || iter < 10_000 || iter > 500_000) return false;
  const candidate = await hashPassword(password, parts[2]);
  return sameSecret(candidate, stored);
}

export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await db
    .prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, tokenHash, now + SESSION_TTL_MS, now)
    .run();
  return token;
}

export async function requireAdmin(
  request: Request,
  env: Env,
): Promise<{ userId: string; username: string; isAdmin: boolean }> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token || !/^[0-9a-f]{64}$/.test(token)) throw new HttpError(401, "Please sign in first");
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id as userId, u.username as username, u.is_admin as isAdmin
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_admin = 1
     LIMIT 1`,
  )
    .bind(tokenHash, Date.now())
    .first<{ userId: string; username: string; isAdmin: number }>();
  if (!row) throw new HttpError(401, "Your session has ended");
  return { userId: row.userId, username: row.username, isAdmin: row.isAdmin === 1 };
}

export function requireApiSecret(request: Request, env: Env): void {
  const provided = request.headers.get("x-api-secret") ?? "";
  if (!env.API_SECRET || !sameSecret(provided, env.API_SECRET)) {
    throw new HttpError(403, "Forbidden");
  }
}

export async function checkRateLimit(
  db: D1Database,
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterMs: number }> {
  const now = Date.now();
  const row = await db
    .prepare("SELECT window_start, count FROM rate_limits WHERE key = ?")
    .bind(key)
    .first<{ window_start: number; count: number }>();

  if (!row || now - row.window_start >= windowMs) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
         ON CONFLICT(key) DO UPDATE SET window_start = excluded.window_start, count = 1`,
      )
      .bind(key, now)
      .run();
    return { ok: true };
  }

  if (row.count >= limit) {
    return { ok: false, retryAfterMs: Math.max(1000, row.window_start + windowMs - now) };
  }

  await db.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ?").bind(key).run();
  return { ok: true };
}
