import { checkRateLimit, createSession, hashPassword, requireAdmin, sha256Hex, verifyPassword } from "./crypto";
import { HttpError, json, requiredText } from "./utils";

const FREE_TRIES = 3;
const STEP_MS = 5 * 60_000;
const FORGET_AFTER_MS = 24 * 60 * 60_000;
const MIN_PASSWORD = 10;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

type DbUser = {
  id: string;
  username: string;
  password_hash: string;
  is_admin: number;
  created_at: number;
};

type DbGuard = {
  key: string;
  failures: number;
  last_failure_at: number;
  locked_until: number;
};

export async function handleSignIn(request: Request, env: Env) {
  const body = (await request.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  const rawUsername = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  const key = rawUsername.trim().toLowerCase().slice(0, 100);
  if (!key || !password) throw new HttpError(400, "Enter your username and password");

  const ip = (request.headers.get("x-client-ip") || request.headers.get("cf-connecting-ip") || "unknown")
    .trim()
    .slice(0, 64);
  const ipLimit = await checkRateLimit(env.DB, `signin-ip:${ip}`, 15, 15 * 60_000);
  if (!ipLimit.ok) {
    const mins = Math.max(1, Math.ceil(ipLimit.retryAfterMs / 60_000));
    throw new HttpError(429, `Too many sign-in attempts from this network. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }

  const now = Date.now();
  const guard = await env.DB.prepare("SELECT * FROM sign_in_guards WHERE key = ?").bind(key).first<DbGuard>();
  if (guard && guard.locked_until > now) {
    const mins = Math.max(1, Math.ceil((guard.locked_until - now) / 60_000));
    throw new HttpError(429, `Too many failed sign-in attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }

  const recordWrong = async (): Promise<never> => {
    const before = guard && now - guard.last_failure_at < FORGET_AFTER_MS ? guard.failures : 0;
    const failures = before + 1;
    const lockMs = failures >= FREE_TRIES ? (failures - FREE_TRIES + 1) * STEP_MS : 0;
    await env.DB.prepare(
      `INSERT INTO sign_in_guards (key, failures, last_failure_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         failures = excluded.failures,
         last_failure_at = excluded.last_failure_at,
         locked_until = excluded.locked_until`,
    )
      .bind(key, failures, now, now + lockMs)
      .run();
    if (lockMs) {
      const mins = Math.max(1, Math.ceil(lockMs / 60_000));
      throw new HttpError(429, `Too many failed attempts. Locked for ${mins} minute${mins === 1 ? "" : "s"}.`);
    }
    const left = FREE_TRIES - failures;
    throw new HttpError(401, `Wrong username or password (${left} ${left === 1 ? "try" : "tries"} left).`);
  };

  const user = await env.DB.prepare("SELECT * FROM users WHERE username = ? LIMIT 1").bind(key).first<DbUser>();
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return await recordWrong();
  }

  if (guard) {
    await env.DB.prepare("DELETE FROM sign_in_guards WHERE key = ?").bind(key).run();
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(now - 2 * 86_400_000),
  ]).catch(() => {});
  const token = await createSession(env.DB, user.id);
  return json({ token, user: { username: user.username, isAdmin: user.is_admin === 1 } });
}

export async function handleSignOut(request: Request, env: Env) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (token && /^[0-9a-f]{64}$/.test(token)) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return json({ ok: true });
}

export async function handleMe(request: Request, env: Env) {
  try {
    const me = await requireAdmin(request, env);
    return json({ username: me.username, isAdmin: me.isAdmin });
  } catch {
    return json(null);
  }
}

export async function handleChangePassword(request: Request, env: Env) {
  const me = await requireAdmin(request, env);
  const body = (await request.json().catch(() => ({}))) as { currentPassword?: unknown; newPassword?: unknown };
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword) throw new HttpError(400, "Enter your current password");
  if (newPassword.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (newPassword.length > 128) throw new HttpError(400, "Password is too long");
  if (newPassword.trim() !== newPassword) throw new HttpError(400, "Password can't start or end with a space");

  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(me.userId).first<DbUser>();
  if (!user || !(await verifyPassword(currentPassword, user.password_hash))) {
    throw new HttpError(401, "Current password is wrong");
  }
  const passwordHash = await hashPassword(newPassword);
  await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(passwordHash, me.userId).run();
  return json({ ok: true });
}

export async function listTeam(request: Request, env: Env) {
  const me = await requireAdmin(request, env);
  const rows = await env.DB.prepare("SELECT id, username, is_admin, created_at FROM users ORDER BY created_at ASC").all<{
    id: string;
    username: string;
    is_admin: number;
    created_at: number;
  }>();
  return json(
    rows.results.map((u) => ({
      _id: u.id,
      username: u.username,
      isAdmin: u.is_admin === 1,
      isMe: u.id === me.userId,
      created: u.created_at,
    })),
  );
}

export async function createTeamMember(request: Request, env: Env) {
  await requireAdmin(request, env);
  const body = (await request.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  const username = requiredText(body.username, 32, "Username").toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  if (!USERNAME_RE.test(username)) {
    throw new HttpError(400, "Username must be 3 to 32 characters: lowercase letters, numbers, dots, dashes or underscores");
  }
  if (password.length < MIN_PASSWORD) throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters`);
  if (password.length > 128) throw new HttpError(400, "Password is too long");
  if (password.trim() !== password) throw new HttpError(400, "Password can't start or end with a space");

  const taken = await env.DB.prepare("SELECT id FROM users WHERE username = ? LIMIT 1").bind(username).first();
  if (taken) throw new HttpError(400, "That username is already taken");

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  await env.DB.prepare("INSERT INTO users (id, username, password_hash, is_admin, created_at) VALUES (?, ?, ?, 1, ?)")
    .bind(id, username, passwordHash, Date.now())
    .run();
  return json({ id });
}

export async function removeTeamMember(request: Request, env: Env, userId: string) {
  const me = await requireAdmin(request, env);
  if (userId === me.userId) throw new HttpError(400, "You can't remove your own account");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
  ]);
  return json({ ok: true });
}
