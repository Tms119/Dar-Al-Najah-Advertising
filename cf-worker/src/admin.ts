import { requireAdmin } from "./crypto";
import { deleteIfUnused } from "./media";
import {
  checkSlug,
  cleanFeatures,
  cleanSpecs,
  HEX_RE,
  HttpError,
  json,
  mediaUrl,
  parseJson,
  requiredText,
  type SpecRow,
  text,
  type VariantRow,
} from "./utils";

type DbCategory = {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  tagline: string;
  color: string;
  tint: string;
  hero_shape: string;
  image_key: string | null;
  sort_order: number;
  is_active: number;
};

type DbGroup = { id: string; category_id: string; name: string; sort_order: number };
type DbProduct = {
  id: string;
  slug: string;
  name: string;
  description: string;
  badge: string | null;
  mockup_shape: string;
  image_keys: string;
  is_featured: number;
  is_active: number;
  sort_order: number;
  specs: string;
  features: string;
  variants: string;
  range_ids: string;
  parent_id: string | null;
  range_group: string | null;
  created_at: number;
};

type DbLink = { id: string; product_id: string; group_id: string; is_primary: number; sort_order: number };

async function swapNeighbour(
  db: D1Database,
  table: "categories" | "groups" | "product_groups",
  ordered: { id: string; sort_order: number }[],
  id: string,
  dir: "up" | "down",
) {
  const idx = ordered.findIndex((r) => r.id === id);
  const nextIdx = dir === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || nextIdx < 0 || nextIdx >= ordered.length) return;
  const normalized = ordered.map((r, i) => {
    let sortOrder = i;
    if (i === idx) sortOrder = nextIdx;
    else if (i === nextIdx) sortOrder = idx;
    return { id: r.id, sortOrder };
  });
  await db.batch(
    normalized.map((r) => db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`).bind(r.sortOrder, r.id)),
  );
}

export async function getOverview(request: Request, env: Env) {
  await requireAdmin(request, env);
  const row = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM products) AS products,
      (SELECT COUNT(*) FROM products WHERE is_active = 1) AS activeProducts,
      (SELECT COUNT(*) FROM products WHERE is_active = 1 AND is_featured = 1) AS featured,
      (SELECT COUNT(*) FROM categories) AS categories,
      (SELECT COUNT(*) FROM invoices WHERE status = 'issued') AS unpaidInvoices`,
  ).first<Record<string, number>>();
  return json(row ?? { products: 0, activeProducts: 0, featured: 0, categories: 0, unpaidInvoices: 0 });
}

export async function getBadgeCounts(request: Request, env: Env) {
  await requireAdmin(request, env);
  const row = await env.DB.prepare("SELECT COUNT(*) AS unpaidInvoices FROM invoices WHERE status = 'issued'").first<{
    unpaidInvoices: number;
  }>();
  return json({ unpaidInvoices: row?.unpaidInvoices ?? 0 });
}

export async function getStructure(request: Request, env: Env, origin: string) {
  await requireAdmin(request, env);
  const withCounts = new URL(request.url).searchParams.get("withCounts") !== "false";

  const [catsRes, groupsRes, linksRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM categories ORDER BY sort_order ASC").all<DbCategory>(),
    env.DB.prepare("SELECT * FROM groups ORDER BY sort_order ASC").all<DbGroup>(),
    withCounts
      ? env.DB.prepare("SELECT group_id, COUNT(*) AS cnt FROM product_groups GROUP BY group_id").all<{
          group_id: string;
          cnt: number;
        }>()
      : Promise.resolve(null),
  ]);

  const counts = new Map<string, number>();
  if (linksRes) {
    for (const r of linksRes.results) counts.set(r.group_id, r.cnt);
  }
  const byCat = new Map<string, DbGroup[]>();
  for (const g of groupsRes.results) {
    const arr = byCat.get(g.category_id);
    if (arr) arr.push(g);
    else byCat.set(g.category_id, [g]);
  }

  return json(
    catsRes.results.map((c) => ({
      _id: c.id,
      slug: c.slug,
      name: c.name,
      shortName: c.short_name,
      tagline: c.tagline,
      color: c.color,
      tint: c.tint,
      heroShape: c.hero_shape,
      imageId: c.image_key,
      imageUrl: mediaUrl(origin, c.image_key),
      sortOrder: c.sort_order,
      isActive: c.is_active === 1,
      groups: (byCat.get(c.id) ?? []).map((g) => ({
        _id: g.id,
        name: g.name,
        sortOrder: g.sort_order,
        productCount: counts.get(g.id) ?? 0,
      })),
    })),
  );
}

export async function saveCategory(request: Request, env: Env) {
  await requireAdmin(request, env);
  const a = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const slug = checkSlug(a.slug);
  const color = String(a.color ?? "");
  const tint = String(a.tint ?? "");
  if (!HEX_RE.test(color) || !HEX_RE.test(tint)) throw new HttpError(400, "Colours must be hex like #2B3BFF");

  const id = typeof a.id === "string" && a.id ? a.id : null;
  const clash = await env.DB.prepare("SELECT id FROM categories WHERE slug = ? LIMIT 1").bind(slug).first<{ id: string }>();
  if (clash && clash.id !== id) throw new HttpError(400, `Another category already uses the slug "${slug}"`);

  const name = requiredText(a.name, 60, "Name");
  const shortName = requiredText(a.shortName, 20, "Short name");
  const tagline = text(a.tagline, 160, "Tagline");
  const heroShape = requiredText(a.heroShape, 30, "Illustration");
  const imageKey = typeof a.imageId === "string" && a.imageId ? a.imageId : null;
  const isActive = a.isActive ? 1 : 0;

  if (id) {
    const before = await env.DB.prepare("SELECT image_key FROM categories WHERE id = ?").bind(id).first<{ image_key: string | null }>();
    if (!before) throw new HttpError(404, "Category not found");
    await env.DB.prepare(
      `UPDATE categories SET slug = ?, name = ?, short_name = ?, tagline = ?, color = ?, tint = ?, hero_shape = ?, image_key = ?, is_active = ? WHERE id = ?`,
    )
      .bind(slug, name, shortName, tagline, color, tint, heroShape, imageKey, isActive, id)
      .run();
    if (before.image_key && before.image_key !== imageKey) await deleteIfUnused(env, [before.image_key]);
    return json({ id });
  }

  const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories").first<{ m: number }>();
  const newId = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO categories (id, slug, name, short_name, tagline, color, tint, hero_shape, image_key, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId, slug, name, shortName, tagline, color, tint, heroShape, imageKey, (maxRow?.m ?? -1) + 1, isActive)
    .run();
  return json({ id: newId });
}

export async function deleteCategory(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const g = await env.DB.prepare("SELECT id FROM groups WHERE category_id = ? LIMIT 1").bind(id).first();
  if (g) throw new HttpError(400, "Delete or move this category's groups first");
  const cat = await env.DB.prepare("SELECT image_key FROM categories WHERE id = ?").bind(id).first<{ image_key: string | null }>();
  await env.DB.prepare("DELETE FROM categories WHERE id = ?").bind(id).run();
  if (cat?.image_key) await deleteIfUnused(env, [cat.image_key]);
  return json({ ok: true });
}

export async function moveCategory(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const { direction } = (await request.json().catch(() => ({}))) as { direction?: "up" | "down" };
  if (direction !== "up" && direction !== "down") throw new HttpError(400, "Invalid direction");
  const cats = await env.DB.prepare("SELECT id, sort_order FROM categories ORDER BY sort_order ASC").all<{
    id: string;
    sort_order: number;
  }>();
  await swapNeighbour(env.DB, "categories", cats.results, id, direction);
  return json({ ok: true });
}

export async function saveGroup(request: Request, env: Env) {
  await requireAdmin(request, env);
  const a = (await request.json().catch(() => ({}))) as { id?: string | null; categoryId?: string; name?: string };
  const name = requiredText(a.name, 60, "Group name");
  const categoryId = String(a.categoryId ?? "");
  const cat = await env.DB.prepare("SELECT id FROM categories WHERE id = ?").bind(categoryId).first();
  if (!cat) throw new HttpError(404, "Category not found");

  if (a.id) {
    await env.DB.prepare("UPDATE groups SET name = ?, category_id = ? WHERE id = ?").bind(name, categoryId, a.id).run();
    return json({ id: a.id });
  }
  const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM groups WHERE category_id = ?")
    .bind(categoryId)
    .first<{ m: number }>();
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO groups (id, category_id, name, sort_order) VALUES (?, ?, ?, ?)")
    .bind(id, categoryId, name, (maxRow?.m ?? -1) + 1)
    .run();
  return json({ id });
}

export async function deleteGroup(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const link = await env.DB.prepare("SELECT id FROM product_groups WHERE group_id = ? LIMIT 1").bind(id).first();
  if (link) throw new HttpError(400, "Move or remove the products in this group first");
  await env.DB.prepare("DELETE FROM groups WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

export async function moveGroup(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const { direction } = (await request.json().catch(() => ({}))) as { direction?: "up" | "down" };
  if (direction !== "up" && direction !== "down") throw new HttpError(400, "Invalid direction");
  const g = await env.DB.prepare("SELECT category_id FROM groups WHERE id = ?").bind(id).first<{ category_id: string }>();
  if (!g) throw new HttpError(404, "Group not found");
  const groups = await env.DB.prepare("SELECT id, sort_order FROM groups WHERE category_id = ? ORDER BY sort_order ASC")
    .bind(g.category_id)
    .all<{ id: string; sort_order: number }>();
  await swapNeighbour(env.DB, "groups", groups.results, id, direction);
  return json({ ok: true });
}

export async function listProducts(request: Request, env: Env, origin: string) {
  await requireAdmin(request, env);
  const [prodsRes, catsRes, groupsRes, linksRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM products ORDER BY sort_order ASC").all<DbProduct>(),
    env.DB.prepare("SELECT * FROM categories").all<DbCategory>(),
    env.DB.prepare("SELECT * FROM groups").all<DbGroup>(),
    env.DB.prepare("SELECT * FROM product_groups").all<DbLink>(),
  ]);

  const byId = new Map(prodsRes.results.map((p) => [p.id, p]));
  const catById = new Map(catsRes.results.map((c) => [c.id, c]));
  const groupById = new Map(groupsRes.results.map((g) => [g.id, g]));
  const linksByProd = new Map<string, DbLink[]>();
  for (const l of linksRes.results) {
    const arr = linksByProd.get(l.product_id);
    if (arr) arr.push(l);
    else linksByProd.set(l.product_id, [l]);
  }

  return json(
    prodsRes.results.map((p) => {
      const parent = p.parent_id ? byId.get(p.parent_id) ?? null : null;
      const links = linksByProd.get(parent?.id ?? p.id) ?? [];
      const primary = links.find((l) => l.is_primary === 1) ?? links[0];
      const group = primary ? groupById.get(primary.group_id) ?? null : null;
      const cat = group ? catById.get(group.category_id) ?? null : null;
      const keys = parseJson<string[]>(p.image_keys, []);
      const specs = parseJson<SpecRow[]>(p.specs, []);
      const features = parseJson<string[]>(p.features, []);
      const variants = parseJson<VariantRow[]>(p.variants, []);
      const rangeIds = parseJson<string[]>(p.range_ids, []);

      return {
        _id: p.id,
        slug: p.slug,
        name: p.name,
        isActive: p.is_active === 1,
        isFeatured: p.is_featured === 1,
        badge: p.badge,
        mockupShape: p.mockup_shape,
        image: keys.length ? mediaUrl(origin, keys[0]) : null,
        categorySlug: cat?.slug ?? null,
        categoryName: cat?.name ?? "Unassigned",
        color: cat?.color ?? "#888888",
        groupName: parent ? `Type of ${parent.name}` : group?.name ?? "No group",
        menuCount: parent ? 0 : links.length,
        parentName: parent?.name ?? null,
        typeCount: rangeIds.length,
        specCount: specs.length + variants.reduce((n, v) => n + (v.specs?.length ?? 0), 0),
        hiddenSpecCount:
          specs.filter((s) => s.hidden).length +
          variants.reduce((n, v) => n + (v.specs ?? []).filter((s) => s.hidden).length, 0),
        featureCount: features.length,
        variantCount: variants.length,
        updated: p.created_at,
      };
    }),
  );
}

export async function getAdminProduct(request: Request, env: Env, origin: string, id: string) {
  await requireAdmin(request, env);
  const p = await env.DB.prepare("SELECT * FROM products WHERE id = ? LIMIT 1").bind(id).first<DbProduct>();
  if (!p) return json(null);

  const links = await env.DB.prepare("SELECT * FROM product_groups WHERE product_id = ?").bind(id).all<DbLink>();
  const imageKeys = parseJson<string[]>(p.image_keys, []);
  const primary = links.results.find((l) => l.is_primary === 1) ?? links.results[0];

  return json({
    _id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    badge: p.badge,
    mockupShape: p.mockup_shape,
    images: imageKeys.map((k) => ({ id: k, url: mediaUrl(origin, k) })),
    isFeatured: p.is_featured === 1,
    isActive: p.is_active === 1,
    sortOrder: p.sort_order,
    specs: parseJson<SpecRow[]>(p.specs, []),
    features: parseJson<string[]>(p.features, []),
    variants: parseJson<VariantRow[]>(p.variants, []),
    rangeIds: parseJson<string[]>(p.range_ids, []),
    parentId: p.parent_id ?? "",
    rangeGroup: p.range_group ?? "",
    groupIds: links.results.map((l) => l.group_id),
    primaryGroupId: primary?.group_id ?? null,
  });
}

export async function getRanges(request: Request, env: Env) {
  await requireAdmin(request, env);
  const rows = await env.DB.prepare("SELECT id, name, range_ids, parent_id, range_group FROM products").all<{
    id: string;
    name: string;
    range_ids: string;
    parent_id: string | null;
    range_group: string | null;
  }>();
  return json(
    rows.results
      .filter((p) => !p.parent_id && parseJson<string[]>(p.range_ids, []).length > 0)
      .map((p) => ({
        _id: p.id,
        name: p.name,
        groups: [
          ...new Set(
            rows.results
              .filter((t) => t.parent_id === p.id && t.range_group)
              .map((t) => t.range_group!),
          ),
        ],
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  );
}

type VariantPatch = { index: number; specs: unknown; features?: unknown };

function mergeVariantSpecs(existing: VariantRow[], patches?: VariantPatch[]) {
  if (!existing.length || !patches?.length) return existing;
  const byIdx = new Map(patches.map((x) => [x.index, x]));
  return existing.map((v, i) => {
    const patch = byIdx.get(i);
    if (!patch) return v;
    return {
      ...v,
      specs: cleanSpecs(patch.specs),
      ...(patch.features !== undefined ? { features: cleanFeatures(patch.features) } : {}),
    };
  });
}

export async function saveProduct(request: Request, env: Env) {
  await requireAdmin(request, env);
  const a = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const idInput = typeof a.id === "string" && a.id ? a.id : null;
  const slug = checkSlug(a.slug);

  const clash = await env.DB.prepare("SELECT id FROM products WHERE slug = ? LIMIT 1").bind(slug).first<{ id: string }>();
  if (clash && clash.id !== idInput) throw new HttpError(400, `Another product already uses the slug "${slug}"`);

  const imageKeys = Array.isArray(a.imageIds) ? a.imageIds.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
  if (imageKeys.length > 12) throw new HttpError(400, "Up to 12 images per product");

  const parentId = typeof a.parentId === "string" && a.parentId ? a.parentId : null;
  if (parentId) {
    const parent = await env.DB.prepare("SELECT parent_id FROM products WHERE id = ?").bind(parentId).first<{ parent_id: string | null }>();
    if (!parent || parent.parent_id) throw new HttpError(400, "Choose a range that is a product in the menu");
    if (parentId === idInput) throw new HttpError(400, "A product can't be a type of itself");
  }

  const rawGroupIds = Array.isArray(a.groupIds) ? a.groupIds.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
  const groupIds = parentId ? [] : [...new Set(rawGroupIds)];
  const primaryGroupId = typeof a.primaryGroupId === "string" && a.primaryGroupId ? a.primaryGroupId : null;

  if (!parentId && !groupIds.length) throw new HttpError(400, "Choose at least one menu group, or a range this is a type of");
  if (!parentId && (!primaryGroupId || !groupIds.includes(primaryGroupId))) {
    throw new HttpError(400, "The primary group must be one of the selected groups");
  }

  if (groupIds.length) {
    const placeholders = groupIds.map(() => "?").join(",");
    const found = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM groups WHERE id IN (${placeholders})`)
      .bind(...groupIds)
      .first<{ cnt: number }>();
    if ((found?.cnt ?? 0) !== groupIds.length) throw new HttpError(400, "A selected group no longer exists");
  }

  const name = requiredText(a.name, 80, "Name");
  const description = requiredText(a.description, 2000, "Description");
  const badge = typeof a.badge === "string" && a.badge.trim() ? requiredText(a.badge, 20, "Badge") : null;
  const mockupShape = requiredText(a.mockupShape, 30, "Illustration");
  const isFeatured = a.isFeatured ? 1 : 0;
  const isActive = a.isActive ? 1 : 0;
  const rangeGroup = parentId ? (typeof a.rangeGroup === "string" ? a.rangeGroup.trim().slice(0, 60) : "") : null;

  const specsProvided = a.specs !== undefined;
  const featuresProvided = a.features !== undefined;
  const nextSpecs = specsProvided ? cleanSpecs(a.specs) : undefined;
  const nextFeatures = featuresProvided ? cleanFeatures(a.features) : undefined;
  const variantPatches = Array.isArray(a.variantSpecs) ? (a.variantSpecs as VariantPatch[]) : undefined;

  let productId = idInput;
  let oldParent: string | null = null;

  if (productId) {
    const before = await env.DB.prepare("SELECT parent_id, image_keys, specs, features, variants FROM products WHERE id = ?")
      .bind(productId)
      .first<{ parent_id: string | null; image_keys: string; specs: string; features: string; variants: string }>();
    if (!before) throw new HttpError(404, "Product not found");
    oldParent = before.parent_id;
    const oldKeys = parseJson<string[]>(before.image_keys, []);
    const existingVariants = parseJson<VariantRow[]>(before.variants, []);
    const nextVariants = mergeVariantSpecs(existingVariants, variantPatches);

    await env.DB.prepare(
      `UPDATE products SET
         slug = ?, name = ?, description = ?, badge = ?, mockup_shape = ?,
         image_keys = ?, is_featured = ?, is_active = ?, parent_id = ?, range_group = ?,
         specs = ?, features = ?, variants = ?
       WHERE id = ?`,
    )
      .bind(
        slug,
        name,
        description,
        badge,
        mockupShape,
        JSON.stringify(imageKeys),
        isFeatured,
        isActive,
        parentId,
        rangeGroup,
        nextSpecs ? JSON.stringify(nextSpecs) : before.specs,
        nextFeatures ? JSON.stringify(nextFeatures) : before.features,
        JSON.stringify(nextVariants),
        productId,
      )
      .run();

    await deleteIfUnused(env, oldKeys.filter((k) => !imageKeys.includes(k)));
  } else {
    productId = crypto.randomUUID();
    const maxRow = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM products").first<{ m: number }>();
    await env.DB.prepare(
      `INSERT INTO products (
         id, slug, name, description, badge, mockup_shape, image_keys,
         is_featured, is_active, sort_order, specs, features, variants, range_ids, parent_id, range_group, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?, ?, ?)`,
    )
      .bind(
        productId,
        slug,
        name,
        description,
        badge,
        mockupShape,
        JSON.stringify(imageKeys),
        isFeatured,
        isActive,
        (maxRow?.m ?? -1) + 1,
        JSON.stringify(nextSpecs ?? []),
        JSON.stringify(nextFeatures ?? []),
        parentId,
        rangeGroup,
        Date.now(),
      )
      .run();
  }

  if (oldParent && oldParent !== parentId) {
    const oldP = await env.DB.prepare("SELECT range_ids FROM products WHERE id = ?").bind(oldParent).first<{ range_ids: string }>();
    if (oldP) {
      const filtered = parseJson<string[]>(oldP.range_ids, []).filter((x) => x !== productId);
      await env.DB.prepare("UPDATE products SET range_ids = ? WHERE id = ?").bind(JSON.stringify(filtered), oldParent).run();
    }
  }
  if (parentId) {
    const par = await env.DB.prepare("SELECT range_ids FROM products WHERE id = ?").bind(parentId).first<{ range_ids: string }>();
    if (par) {
      const list = parseJson<string[]>(par.range_ids, []);
      if (!list.includes(productId)) {
        await env.DB.prepare("UPDATE products SET range_ids = ? WHERE id = ?")
          .bind(JSON.stringify([...list, productId]), parentId)
          .run();
      }
    }
  }

  const existingLinks = await env.DB.prepare("SELECT * FROM product_groups WHERE product_id = ?").bind(productId).all<DbLink>();
  const batch: D1PreparedStatement[] = [];
  for (const l of existingLinks.results) {
    const isPrimary = l.group_id === primaryGroupId ? 1 : 0;
    if (!groupIds.includes(l.group_id)) batch.push(env.DB.prepare("DELETE FROM product_groups WHERE id = ?").bind(l.id));
    else if (l.is_primary !== isPrimary) batch.push(env.DB.prepare("UPDATE product_groups SET is_primary = ? WHERE id = ?").bind(isPrimary, l.id));
  }
  for (const gid of groupIds) {
    if (existingLinks.results.some((l) => l.group_id === gid)) continue;
    const maxOrder = await env.DB.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM product_groups WHERE group_id = ?")
      .bind(gid)
      .first<{ m: number }>();
    batch.push(
      env.DB.prepare("INSERT INTO product_groups (id, product_id, group_id, is_primary, sort_order) VALUES (?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), productId, gid, gid === primaryGroupId ? 1 : 0, (maxOrder?.m ?? -1) + 1),
    );
  }
  if (batch.length) await env.DB.batch(batch);

  return json({ id: productId });
}

export async function saveProductSpecs(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const body = (await request.json().catch(() => ({}))) as {
    specs?: unknown;
    features?: unknown;
    variantSpecs?: VariantPatch[];
  };
  const p = await env.DB.prepare("SELECT variants FROM products WHERE id = ?").bind(id).first<{ variants: string }>();
  if (!p) throw new HttpError(404, "Product not found");

  const nextSpecs = cleanSpecs(body.specs ?? []);
  const nextFeatures = cleanFeatures(body.features ?? []);
  const nextVariants = mergeVariantSpecs(parseJson<VariantRow[]>(p.variants, []), body.variantSpecs);

  await env.DB.prepare("UPDATE products SET specs = ?, features = ?, variants = ? WHERE id = ?")
    .bind(JSON.stringify(nextSpecs), JSON.stringify(nextFeatures), JSON.stringify(nextVariants), id)
    .run();
  return json({ ok: true });
}

export async function setProductFlag(request: Request, env: Env, id: string, field: "is_active" | "is_featured") {
  await requireAdmin(request, env);
  const body = (await request.json().catch(() => ({}))) as { value?: unknown };
  const val = body.value ? 1 : 0;
  const res = await env.DB.prepare(`UPDATE products SET ${field} = ? WHERE id = ?`).bind(val, id).run();
  if (!res.meta.changes) throw new HttpError(404, "Product not found");
  return json({ ok: true });
}

export async function deleteProduct(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const p = await env.DB.prepare("SELECT range_ids, image_keys, variants FROM products WHERE id = ?")
    .bind(id)
    .first<{ range_ids: string; image_keys: string; variants: string }>();
  if (!p) return json({ ok: true });
  const rangeIds = parseJson<string[]>(p.range_ids, []);
  if (rangeIds.length) {
    throw new HttpError(400, `This range has ${rangeIds.length} types. Delete them or move them to another range first.`);
  }

  const parents = await env.DB.prepare("SELECT id, range_ids FROM products WHERE range_ids LIKE ?")
    .bind(`%${id}%`)
    .all<{ id: string; range_ids: string }>();
  const batch: D1PreparedStatement[] = [];
  for (const par of parents.results) {
    const arr = parseJson<string[]>(par.range_ids, []);
    if (arr.includes(id)) {
      batch.push(env.DB.prepare("UPDATE products SET range_ids = ? WHERE id = ?").bind(JSON.stringify(arr.filter((x) => x !== id)), par.id));
    }
  }
  batch.push(env.DB.prepare("DELETE FROM product_groups WHERE product_id = ?").bind(id));
  batch.push(env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id));
  await env.DB.batch(batch);

  const imgKeys = parseJson<string[]>(p.image_keys, []);
  const varKeys = parseJson<VariantRow[]>(p.variants, []).map((v) => v.imageKey);
  await deleteIfUnused(env, [...imgKeys, ...varKeys]);
  return json({ ok: true });
}

export async function getGroupProducts(request: Request, env: Env, groupId: string) {
  await requireAdmin(request, env);
  const rows = await env.DB.prepare(
    `SELECT pg.id AS linkId, p.id AS productId, p.name, p.is_active AS isActive, p.mockup_shape AS mockupShape
     FROM product_groups pg
     JOIN products p ON p.id = pg.product_id
     WHERE pg.group_id = ?
     ORDER BY pg.sort_order ASC`,
  )
    .bind(groupId)
    .all<{ linkId: string; productId: string; name: string; isActive: number; mockupShape: string }>();
  return json(rows.results.map((r) => ({ ...r, isActive: r.isActive === 1 })));
}

export async function moveProductInGroup(request: Request, env: Env, linkId: string) {
  await requireAdmin(request, env);
  const { direction } = (await request.json().catch(() => ({}))) as { direction?: "up" | "down" };
  if (direction !== "up" && direction !== "down") throw new HttpError(400, "Invalid direction");
  const link = await env.DB.prepare("SELECT group_id FROM product_groups WHERE id = ?").bind(linkId).first<{ group_id: string }>();
  if (!link) throw new HttpError(404, "Not found");
  const ordered = await env.DB.prepare("SELECT id, sort_order FROM product_groups WHERE group_id = ? ORDER BY sort_order ASC")
    .bind(link.group_id)
    .all<{ id: string; sort_order: number }>();
  await swapNeighbour(env.DB, "product_groups", ordered.results, linkId, direction);
  return json({ ok: true });
}

type HeroSlideInput = { slug?: unknown; short?: unknown; subtitle?: unknown };

async function ensureSettingsTable(db: D1Database) {
  await db
    .prepare("CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)")
    .run();
}

export async function getHeroSlides(request: Request, env: Env, origin: string) {
  await requireAdmin(request, env);
  await ensureSettingsTable(env.DB);
  const [row, prodsRes] = await Promise.all([
    env.DB.prepare("SELECT value FROM site_settings WHERE key = 'hero_slides' LIMIT 1").first<{ value: string }>(),
    env.DB.prepare("SELECT slug, name, description, image_keys, parent_id FROM products WHERE is_active = 1 ORDER BY is_featured DESC, sort_order ASC")
      .all<{ slug: string; name: string; description: string; image_keys: string; parent_id: string | null }>(),
  ]);
  const saved = parseJson<Array<{ slug: string; short?: string; subtitle?: string }>>(row?.value ?? "[]", []);
  const catalog = prodsRes.results.map((p) => {
    const keys = parseJson<string[]>(p.image_keys, []);
    return {
      slug: p.slug,
      name: p.name,
      description: p.description,
      image: keys.length ? mediaUrl(origin, keys[0]) : null,
      isSubType: Boolean(p.parent_id),
    };
  });
  return json({ slides: saved, products: catalog });
}

export async function saveHeroSlides(request: Request, env: Env) {
  await requireAdmin(request, env);
  await ensureSettingsTable(env.DB);
  const body = (await request.json().catch(() => ({}))) as { slides?: HeroSlideInput[] };
  const raw = Array.isArray(body.slides) ? body.slides : [];
  if (raw.length > 10) throw new HttpError(400, "Up to 10 banner products allowed");
  const seen = new Set<string>();
  const cleaned: Array<{ slug: string; short: string; subtitle: string }> = [];
  for (const item of raw) {
    const slug = String(item?.slug ?? "").trim().toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    cleaned.push({
      slug,
      short: String(item?.short ?? "").trim().slice(0, 24),
      subtitle: String(item?.subtitle ?? "").trim().slice(0, 180),
    });
  }
  await env.DB.prepare(
    `INSERT INTO site_settings (key, value, updated_at) VALUES ('hero_slides', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  )
    .bind(JSON.stringify(cleaned), Date.now())
    .run();
  return json({ ok: true, slides: cleaned });
}
