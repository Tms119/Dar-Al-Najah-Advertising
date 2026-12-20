import { json, mediaUrl, parseJson, type SpecRow, type VariantRow } from "./utils";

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

type DbGroup = {
  id: string;
  category_id: string;
  name: string;
  sort_order: number;
};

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
};

type DbLink = {
  id: string;
  product_id: string;
  group_id: string;
  is_primary: number;
  sort_order: number;
};

function toCard(
  p: DbProduct,
  cat: DbCategory,
  groupName: string,
  origin: string,
) {
  const keys = parseJson<string[]>(p.image_keys, []);
  const rangeIds = parseJson<string[]>(p.range_ids, []);
  return {
    id: p.slug,
    name: p.name,
    shape: p.mockup_shape,
    category: cat.slug,
    categoryName: cat.name,
    group: groupName,
    color: cat.color,
    tint: cat.tint,
    badge: p.badge,
    featured: p.is_featured === 1,
    image: keys.length ? mediaUrl(origin, keys[0]) : null,
    typeCount: rangeIds.length,
  };
}

export async function getCatalog(env: Env, origin: string) {
  const [catsRes, groupsRes, prodsRes, linksRes, heroRow] = await Promise.all([
    env.DB.prepare("SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC").all<DbCategory>(),
    env.DB.prepare("SELECT * FROM groups ORDER BY sort_order ASC").all<DbGroup>(),
    env.DB.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY sort_order ASC").all<DbProduct>(),
    env.DB.prepare("SELECT * FROM product_groups ORDER BY sort_order ASC").all<DbLink>(),
    env.DB.prepare("SELECT value FROM site_settings WHERE key = 'hero_slides' LIMIT 1")
      .first<{ value: string }>()
      .catch(() => null),
  ]);

  const cats = catsRes.results;
  const prodById = new Map(prodsRes.results.map((p) => [p.id, p]));
  const catById = new Map(cats.map((c) => [c.id, c]));

  const groupsByCat = new Map<string, DbGroup[]>();
  for (const g of groupsRes.results) {
    const arr = groupsByCat.get(g.category_id);
    if (arr) arr.push(g);
    else groupsByCat.set(g.category_id, [g]);
  }

  const linksByGroup = new Map<string, DbLink[]>();
  const livePrimary = new Set<string>();
  const groupById = new Map(groupsRes.results.map((g) => [g.id, g]));
  for (const l of linksRes.results) {
    const arr = linksByGroup.get(l.group_id);
    if (arr) arr.push(l);
    else linksByGroup.set(l.group_id, [l]);
    const grp = groupById.get(l.group_id);
    if (grp && catById.has(grp.category_id) && l.is_primary === 1) {
      livePrimary.add(l.product_id);
    }
  }

  const categories = [];
  const placed = new Set<string>();
  const cardSources: { p: DbProduct; cat: DbCategory; group: string }[] = [];
  const memberships = new Map<string, { c: string; g: string }[]>();

  for (const c of cats) {
    const rawGroups = groupsByCat.get(c.id) ?? [];
    const groups = [];
    for (const g of rawGroups) {
      const links = linksByGroup.get(g.id) ?? [];
      const items = [];
      for (const l of links) {
        const p = prodById.get(l.product_id);
        if (!p || p.parent_id) continue;
        const keys = parseJson<string[]>(p.image_keys, []);
        items.push({
          name: p.name,
          slug: p.slug,
          shape: p.mockup_shape,
          image: keys.length ? mediaUrl(origin, keys[0]) : null,
        });
        const m = memberships.get(p.id) ?? [];
        if (!m.some((x) => x.c === c.slug && x.g === g.name)) m.push({ c: c.slug, g: g.name });
        memberships.set(p.id, m);
        if (!placed.has(p.id) && (l.is_primary === 1 || !livePrimary.has(p.id))) {
          placed.add(p.id);
          cardSources.push({ p, cat: c, group: g.name });
        }
      }
      if (items.length) groups.push({ name: g.name, items });
    }
    if (groups.length) {
      categories.push({
        id: c.slug,
        name: c.name,
        short: c.short_name,
        tagline: c.tagline,
        color: c.color,
        tint: c.tint,
        hero: c.hero_shape,
        image: mediaUrl(origin, c.image_key),
        count: groups.reduce((a, x) => a + x.items.length, 0),
        groups,
      });
    }
  }

  const products = cardSources.map(({ p, cat, group }) => ({
    ...toCard(p, cat, group, origin),
    in: memberships.get(p.id) ?? [],
  }));

  const types: {
    id: string;
    name: string;
    image: string | null;
    range: string;
    group: string;
  }[] = [];

  for (const { p } of cardSources) {
    for (const tid of parseJson<string[]>(p.range_ids, [])) {
      const t = prodById.get(tid);
      if (!t || !t.parent_id || t.parent_id !== p.id) continue;
      const tKeys = parseJson<string[]>(t.image_keys, []);
      types.push({
        id: t.slug,
        name: t.name,
        image: tKeys.length ? mediaUrl(origin, tKeys[0]) : null,
        range: p.slug,
        group: t.range_group ?? "",
      });
    }
  }

  const prodBySlug = new Map(prodsRes.results.map((p) => [p.slug, p]));
  const cardBySlug = new Map(products.map((p) => [p.id, p]));
  const rawHero = parseJson<Array<{ slug?: string; short?: string; subtitle?: string }>>(heroRow?.value ?? "[]", []);
  const heroSlides = rawHero
    .map((item) => {
      const slug = String(item?.slug ?? "").trim();
      const dbP = prodBySlug.get(slug);
      if (!dbP) return null;
      const parentDb = dbP.parent_id ? prodById.get(dbP.parent_id) : null;
      const card = cardBySlug.get(parentDb?.slug ?? dbP.slug);
      const keys = parseJson<string[]>(dbP.image_keys, []);
      return {
        id: dbP.slug,
        title: dbP.name,
        short: String(item?.short ?? "").trim() || dbP.name.split(" ").slice(0, 2).join(" "),
        eyebrow: card?.categoryName ?? "Featured",
        subtitle: String(item?.subtitle ?? "").trim() || dbP.description,
        cta: `Explore ${dbP.name}`,
        href: `/products/${dbP.slug}`,
        image: keys.length ? mediaUrl(origin, keys[0]) : card?.image ?? null,
        color: card?.color ?? "#2B3BFF",
        tint: card?.tint ?? "#F6F2EC",
        spec: (card?.group ?? "CUSTOM PRINT").toUpperCase(),
      };
    })
    .filter(Boolean);

  return json({ categories, products, types, heroSlides });
}

export async function getProductBySlug(env: Env, origin: string, slug: string) {
  const p = await env.DB.prepare("SELECT * FROM products WHERE slug = ? LIMIT 1").bind(slug).first<DbProduct>();
  if (!p) return json(null);

  const parent = p.parent_id
    ? await env.DB.prepare("SELECT * FROM products WHERE id = ? LIMIT 1").bind(p.parent_id).first<DbProduct>()
    : null;

  const ownerId = parent?.id ?? p.id;
  const linkRow = await env.DB.prepare(
    `SELECT g.id as gid, g.name as gname, c.*
     FROM product_groups pg
     JOIN groups g ON g.id = pg.group_id
     JOIN categories c ON c.id = g.category_id
     WHERE pg.product_id = ?
     ORDER BY pg.is_primary DESC, pg.sort_order ASC
     LIMIT 1`,
  )
    .bind(ownerId)
    .first<DbCategory & { gid: string; gname: string }>();

  if (!linkRow) return json(null);

  if (p.is_active !== 1 || linkRow.is_active !== 1 || (parent && parent.is_active !== 1)) {
    return json({
      status: "inactive" as const,
      categorySlug: linkRow.is_active === 1 ? linkRow.slug : null,
    });
  }

  const ownerRangeIds = parseJson<string[]>((parent ?? p).range_ids, []);
  const rangeOwner = parent ?? (ownerRangeIds.length ? p : null);
  let range: {
    slug: string;
    name: string;
    items: { slug: string; name: string; group: string; badge: string | null; image: string | null }[];
  } | null = null;

  if (rangeOwner) {
    const rIds = parseJson<string[]>(rangeOwner.range_ids, []);
    const items: { slug: string; name: string; group: string; badge: string | null; image: string | null }[] = [];
    if (rIds.length) {
      const placeholders = rIds.map(() => "?").join(",");
      const childrenRes = await env.DB.prepare(
        `SELECT * FROM products WHERE id IN (${placeholders}) AND is_active = 1`,
      )
        .bind(...rIds)
        .all<DbProduct>();
      const childMap = new Map(childrenRes.results.map((c) => [c.id, c]));
      for (const cid of rIds) {
        const c = childMap.get(cid);
        if (!c) continue;
        const cKeys = parseJson<string[]>(c.image_keys, []);
        items.push({
          slug: c.slug,
          name: c.name,
          group: c.range_group ?? "",
          badge: c.badge,
          image: cKeys.length ? mediaUrl(origin, cKeys[0]) : null,
        });
      }
    }
    range = { slug: rangeOwner.slug, name: rangeOwner.name, items };
  }

  const more: { slug: string; name: string; image: string | null }[] = [];
  if (!range) {
    const seen = new Set<string>([p.id]);
    const catLinks = await env.DB.prepare(
      `SELECT DISTINCT p.*
       FROM groups g
       JOIN product_groups pg ON pg.group_id = g.id
       JOIN products p ON p.id = pg.product_id
       WHERE g.category_id = ? AND p.is_active = 1 AND p.parent_id IS NULL AND p.id != ?
       ORDER BY CASE WHEN g.id = ? THEN 0 ELSE 1 END, g.sort_order ASC, pg.sort_order ASC
       LIMIT 16`,
    )
      .bind(linkRow.id, p.id, linkRow.gid)
      .all<DbProduct>();
    for (const r of catLinks.results) {
      if (more.length >= 12 || seen.has(r.id)) continue;
      seen.add(r.id);
      const rKeys = parseJson<string[]>(r.image_keys, []);
      more.push({ slug: r.slug, name: r.name, image: rKeys.length ? mediaUrl(origin, rKeys[0]) : null });
    }
  }

  const rawImages = parseJson<string[]>(p.image_keys, []);
  const images = rawImages.map((k) => mediaUrl(origin, k)).filter((u): u is string => Boolean(u));
  const rawVariants = parseJson<VariantRow[]>(p.variants, []);
  const variants = rawVariants.map((x) => ({
    name: x.name,
    group: x.group,
    desc: x.desc,
    specs: x.specs ?? [],
    features: x.features ?? [],
    image: mediaUrl(origin, x.imageKey),
  }));

  return json({
    status: "ok" as const,
    product: {
      ...toCard(p, linkRow, linkRow.gname, origin),
      images,
      desc: p.description,
      specs: parseJson<SpecRow[]>(p.specs, []),
      features: parseJson<string[]>(p.features, []),
      variants,
      parent: parent ? { slug: parent.slug, name: parent.name } : null,
      rangeGroup: p.range_group ?? "",
    },
    range,
    more,
  });
}

export async function getCategoryPage(env: Env, origin: string, slug: string) {
  const cat = await env.DB.prepare("SELECT * FROM categories WHERE slug = ? AND is_active = 1 LIMIT 1")
    .bind(slug)
    .first<DbCategory>();
  if (!cat) return json(null);

  const [groupsRes, linksRes, prodsRes] = await Promise.all([
    env.DB.prepare("SELECT * FROM groups WHERE category_id = ? ORDER BY sort_order ASC").bind(cat.id).all<DbGroup>(),
    env.DB.prepare(
      `SELECT pg.* FROM product_groups pg
       JOIN groups g ON g.id = pg.group_id
       WHERE g.category_id = ?
       ORDER BY pg.sort_order ASC`,
    )
      .bind(cat.id)
      .all<DbLink>(),
    env.DB.prepare(
      `SELECT DISTINCT p.* FROM products p
       JOIN product_groups pg ON pg.product_id = p.id
       JOIN groups g ON g.id = pg.group_id
       WHERE g.category_id = ? AND p.is_active = 1`,
    )
      .bind(cat.id)
      .all<DbProduct>(),
  ]);

  const prodMap = new Map(prodsRes.results.map((p) => [p.id, p]));
  const sections = [];
  for (const g of groupsRes.results) {
    const links = linksRes.results.filter((l) => l.group_id === g.id);
    const items = [];
      for (const l of links) {
        const p = prodMap.get(l.product_id);
        if (!p) continue;
        const pKeys = parseJson<string[]>(p.image_keys, []);
        items.push({
          slug: p.slug,
          name: p.name,
          desc: p.description,
          badge: p.badge,
          shape: p.mockup_shape,
          image: pKeys.length ? mediaUrl(origin, pKeys[0]) : null,
        });
      }
    if (items.length) sections.push({ name: g.name, items });
  }

  return json({
    slug: cat.slug,
    name: cat.name,
    tagline: cat.tagline,
    color: cat.color,
    tint: cat.tint,
    hero: cat.hero_shape,
    image: mediaUrl(origin, cat.image_key),
    sections,
  });
}
