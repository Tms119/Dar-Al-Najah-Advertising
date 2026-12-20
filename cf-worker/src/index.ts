import {
  deleteCategory,
  deleteGroup,
  deleteProduct,
  getAdminProduct,
  getBadgeCounts,
  getGroupProducts,
  getHeroSlides,
  getOverview,
  getRanges,
  getStructure,
  listProducts,
  moveCategory,
  moveGroup,
  moveProductInGroup,
  saveCategory,
  saveGroup,
  saveHeroSlides,
  saveProduct,
  saveProductSpecs,
  setProductFlag,
} from "./admin";
import {
  createTeamMember,
  handleChangePassword,
  handleMe,
  handleSignIn,
  handleSignOut,
  listTeam,
  removeTeamMember,
} from "./authRoutes";
import { getCatalog, getCategoryPage, getProductBySlug } from "./catalog";
import { hashPassword, requireApiSecret } from "./crypto";
import {
  deleteInvoice,
  getInvoice,
  getInvoiceSettings,
  invoiceProductPicker,
  listInvoices,
  saveInvoice,
  saveInvoiceSettings,
  setInvoiceStatus,
} from "./invoices";
import { serveMedia, uploadMedia } from "./media";
import {
  adminCreatePass,
  adminDeleteMockup,
  adminDeletePass,
  adminResetPass,
  adminSetPassActive,
  adminStudioData,
  studioEndSession,
  studioGenerate,
  studioGetSession,
  studioStartSession,
} from "./studio";
import { HttpError, json } from "./utils";

const EXACT_ORIGINS = new Set([
  "https://daralnajahadv.ae",
  "https://www.daralnajahadv.ae",
  "https://daralnajah.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

function isAllowedOrigin(origin: string): boolean {
  if (EXACT_ORIGINS.has(origin)) return true;
  return /^https:\/\/daralnajah(?:-[a-z0-9-]+)?\.vercel\.app$/.test(origin);
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !isAllowedOrigin(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Api-Secret, X-Studio-Token",
    Vary: "Origin",
  };
}

async function handleInternalMediaUpload(request: Request, env: Env, key: string) {
  requireApiSecret(request, env);
  const cleanKey = decodeURIComponent(key).replace(/^\/+/, "");
  if (!cleanKey || cleanKey.includes("..")) throw new HttpError(400, "Invalid media key");
  const contentType = request.headers.get("content-type") ?? "image/webp";
  const body = await request.arrayBuffer();
  if (!body.byteLength) throw new HttpError(400, "Empty file");
  await env.MEDIA.put(cleanKey, body, { httpMetadata: { contentType } });
  return json({ ok: true, key: cleanKey });
}

async function handleInternalAdminBootstrap(request: Request, env: Env) {
  requireApiSecret(request, env);
  const body = (await request.json().catch(() => ({}))) as { username?: string; password?: string };
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!username || password.length < 10) throw new HttpError(400, "Invalid admin credentials");
  const passwordHash = await hashPassword(password);
  const existing = await env.DB.prepare("SELECT id FROM users WHERE username = ? LIMIT 1")
    .bind(username)
    .first<{ id: string }>();
  if (existing) {
    await env.DB.prepare("UPDATE users SET password_hash = ?, is_admin = 1 WHERE id = ?")
      .bind(passwordHash, existing.id)
      .run();
    return json({ ok: true, id: existing.id, updated: true });
  }
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO users (id, username, password_hash, is_admin, created_at) VALUES (?, ?, ?, 1, ?)")
    .bind(id, username, passwordHash, Date.now())
    .run();
  return json({ ok: true, id, updated: false });
}

async function handleInternalSeedBatch(request: Request, env: Env) {
  requireApiSecret(request, env);
  const body = (await request.json().catch(() => ({}))) as {
    statements?: Array<{ sql: string; params?: unknown[] }>;
  };
  const list = Array.isArray(body.statements) ? body.statements : [];
  if (!list.length || list.length > 200) {
    throw new HttpError(400, "statements must be 1..200 items");
  }
  const stmts = list.map((s) => {
    const p = Array.isArray(s.params) ? s.params : [];
    return env.DB.prepare(String(s.sql)).bind(...p);
  });
  await env.DB.batch(stmts);
  return json({ ok: true, count: stmts.length });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const origin = url.origin;

    try {
      let res: Response | null = null;

      if (path !== "/admin/upload" && !path.startsWith("/internal/media/")) {
        const len = Number(request.headers.get("content-length") ?? 0);
        if (len > 4_000_000) return json({ error: "Payload too large" }, 413, corsHeaders(request));
      }

      if (path.startsWith("/auth/") || path.startsWith("/studio/") || path.startsWith("/admin/")) {
        requireApiSecret(request, env);
      }

      if (path === "/health") {
        res = json({ ok: true });
      } else if ((request.method === "GET" || request.method === "HEAD") && path.startsWith("/media/")) {
        return await serveMedia(request, env, path.slice("/media/".length), ctx);
      } else if (request.method === "GET" && path === "/public/catalog") {
        res = await getCatalog(env, origin);
      } else if (request.method === "GET" && path.startsWith("/public/product/")) {
        res = await getProductBySlug(env, origin, decodeURIComponent(path.slice("/public/product/".length)));
      } else if (request.method === "GET" && path.startsWith("/public/category/")) {
        res = await getCategoryPage(env, origin, decodeURIComponent(path.slice("/public/category/".length)));
      } else if (request.method === "POST" && path === "/auth/signin") {
        res = await handleSignIn(request, env);
      } else if (request.method === "POST" && path === "/auth/signout") {
        res = await handleSignOut(request, env);
      } else if (request.method === "GET" && path === "/auth/me") {
        res = await handleMe(request, env);
      } else if (request.method === "POST" && path === "/auth/change-password") {
        res = await handleChangePassword(request, env);
      } else if (request.method === "GET" && path === "/admin/overview") {
        res = await getOverview(request, env);
      } else if (request.method === "GET" && path === "/admin/badges") {
        res = await getBadgeCounts(request, env);
      } else if (request.method === "GET" && path === "/admin/structure") {
        res = await getStructure(request, env, origin);
      } else if (request.method === "POST" && path === "/admin/categories") {
        res = await saveCategory(request, env);
      } else if (request.method === "DELETE" && path.startsWith("/admin/categories/")) {
        res = await deleteCategory(request, env, decodeURIComponent(path.slice("/admin/categories/".length)));
      } else if (request.method === "POST" && /^\/admin\/categories\/[^/]+\/move$/.test(path)) {
        res = await moveCategory(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "POST" && path === "/admin/groups") {
        res = await saveGroup(request, env);
      } else if (request.method === "DELETE" && path.startsWith("/admin/groups/") && !path.includes("/products")) {
        res = await deleteGroup(request, env, decodeURIComponent(path.slice("/admin/groups/".length)));
      } else if (request.method === "POST" && /^\/admin\/groups\/[^/]+\/move$/.test(path)) {
        res = await moveGroup(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "GET" && /^\/admin\/groups\/[^/]+\/products$/.test(path)) {
        res = await getGroupProducts(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "POST" && /^\/admin\/group-links\/[^/]+\/move$/.test(path)) {
        res = await moveProductInGroup(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "GET" && path === "/admin/ranges") {
        res = await getRanges(request, env);
      } else if (request.method === "GET" && path === "/admin/hero-slides") {
        res = await getHeroSlides(request, env, origin);
      } else if (request.method === "PUT" && path === "/admin/hero-slides") {
        res = await saveHeroSlides(request, env);
      } else if (request.method === "POST" && path === "/admin/upload") {
        res = await uploadMedia(request, env);
      } else if (request.method === "GET" && path === "/admin/products") {
        res = await listProducts(request, env, origin);
      } else if (request.method === "POST" && path === "/admin/products") {
        res = await saveProduct(request, env);
      } else if (request.method === "GET" && /^\/admin\/products\/[^/]+$/.test(path)) {
        res = await getAdminProduct(request, env, origin, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "PATCH" && /^\/admin\/products\/[^/]+\/specs$/.test(path)) {
        res = await saveProductSpecs(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "PATCH" && /^\/admin\/products\/[^/]+\/active$/.test(path)) {
        res = await setProductFlag(request, env, decodeURIComponent(path.split("/")[3]), "is_active");
      } else if (request.method === "PATCH" && /^\/admin\/products\/[^/]+\/featured$/.test(path)) {
        res = await setProductFlag(request, env, decodeURIComponent(path.split("/")[3]), "is_featured");
      } else if (request.method === "DELETE" && /^\/admin\/products\/[^/]+$/.test(path)) {
        res = await deleteProduct(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "GET" && path === "/admin/team") {
        res = await listTeam(request, env);
      } else if (request.method === "POST" && path === "/admin/team") {
        res = await createTeamMember(request, env);
      } else if (request.method === "DELETE" && /^\/admin\/team\/[^/]+$/.test(path)) {
        res = await removeTeamMember(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "GET" && path === "/admin/invoices/settings") {
        res = await getInvoiceSettings(request, env);
      } else if (request.method === "PUT" && path === "/admin/invoices/settings") {
        res = await saveInvoiceSettings(request, env);
      } else if (request.method === "GET" && path === "/admin/invoices/picker") {
        res = await invoiceProductPicker(request, env);
      } else if (request.method === "GET" && path === "/admin/invoices") {
        res = await listInvoices(request, env);
      } else if (request.method === "POST" && path === "/admin/invoices") {
        res = await saveInvoice(request, env);
      } else if (request.method === "GET" && /^\/admin\/invoices\/[^/]+$/.test(path)) {
        res = await getInvoice(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "PATCH" && /^\/admin\/invoices\/[^/]+\/status$/.test(path)) {
        res = await setInvoiceStatus(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "DELETE" && /^\/admin\/invoices\/[^/]+$/.test(path)) {
        res = await deleteInvoice(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "GET" && path === "/admin/mockups") {
        res = await adminStudioData(request, env, origin);
      } else if (request.method === "POST" && path === "/admin/mockups/passes") {
        res = await adminCreatePass(request, env);
      } else if (request.method === "PATCH" && /^\/admin\/mockups\/passes\/[^/]+\/active$/.test(path)) {
        res = await adminSetPassActive(request, env, decodeURIComponent(path.split("/")[4]));
      } else if (request.method === "POST" && /^\/admin\/mockups\/passes\/[^/]+\/reset$/.test(path)) {
        res = await adminResetPass(request, env, decodeURIComponent(path.split("/")[4]));
      } else if (request.method === "DELETE" && /^\/admin\/mockups\/passes\/[^/]+$/.test(path)) {
        res = await adminDeletePass(request, env, decodeURIComponent(path.split("/")[4]));
      } else if (request.method === "DELETE" && /^\/admin\/mockups\/[^/]+$/.test(path)) {
        res = await adminDeleteMockup(request, env, decodeURIComponent(path.split("/")[3]));
      } else if (request.method === "POST" && path === "/studio/session") {
        res = await studioStartSession(request, env);
      } else if (request.method === "GET" && path === "/studio/session") {
        res = await studioGetSession(request, env, origin);
      } else if (request.method === "DELETE" && path === "/studio/session") {
        res = await studioEndSession(request, env);
      } else if (request.method === "POST" && path === "/studio/generate") {
        res = await studioGenerate(request, env, origin);
      } else if (request.method === "PUT" && path.startsWith("/internal/media/")) {
        res = await handleInternalMediaUpload(request, env, path.slice("/internal/media/".length));
      } else if (request.method === "POST" && path === "/internal/bootstrap-admin") {
        res = await handleInternalAdminBootstrap(request, env);
      } else if (request.method === "POST" && path === "/internal/seed-batch") {
        res = await handleInternalSeedBatch(request, env);
      } else {
        res = json({ error: "Not found" }, 404);
      }

      const cors = corsHeaders(request);
      if (Object.keys(cors).length) {
        const headers = new Headers(res.headers);
        for (const [k, v] of Object.entries(cors)) headers.set(k, v);
        return new Response(res.body, { status: res.status, headers });
      }
      return res;
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      const message = err instanceof HttpError ? err.message : "Something went wrong";
      if (status === 500) console.error("Worker unhandled error:", path, err);
      return json({ error: message }, status, corsHeaders(request));
    }
  },
};
