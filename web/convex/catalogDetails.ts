import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { productSpec } from "./schema";
import { runPhotoModel, sniffType, isQuotaError } from "./lib/imageModel";
import { deleteIfUnused } from "./lib/files";

/* Product details (specs, features, variants) and the Vehicle Branding
   category, loaded from the CLI. After loading, everything is edited like
   any other product. CLI only:
     npx convex run catalogDetails:importDetails "$(cat details.json)"
     npx convex run catalogDetails:setupCategory "$(cat vehicle.json)"
     npx convex run catalogDetails:variantPhotosUntilDone */

const variantInput = v.object({
  name: v.string(),
  group: v.string(),
  desc: v.string(),
  specs: v.array(productSpec),
  features: v.array(v.string()),
});

const detailsInput = v.object({
  specs: v.array(productSpec),
  features: v.array(v.string()),
  variants: v.array(variantInput),
});

const bySlug = (ctx: Pick<QueryCtx, "db">, slug: string) =>
  ctx.db.query("products").withIndex("by_slug", (q) => q.eq("slug", slug)).unique();

/** Sets specs, features and variants on existing products (matched by slug).
    A variant keeps its photo when one with the same name already exists;
    photos of variants that are no longer listed are deleted. */
export const importDetails = internalMutation({
  args: { items: v.array(v.object({ slug: v.string(), details: detailsInput })) },
  returns: v.object({ updated: v.number(), missing: v.array(v.string()) }),
  handler: async (ctx, { items }) => {
    let updated = 0;
    const missing: string[] = [];
    for (const { slug, details } of items) {
      const p = await bySlug(ctx, slug);
      if (!p) { missing.push(slug); continue; }
      const old = new Map((p.variants ?? []).map((x) => [x.name, x.imageId]));
      const variants = details.variants.map((x) => ({ ...x, imageId: old.get(x.name) ?? null }));
      const kept = new Set(variants.map((x) => x.imageId));
      await ctx.db.patch(p._id, { specs: details.specs, features: details.features, variants });
      await deleteIfUnused(ctx, [...old.values()].filter((img) => img && !kept.has(img)));
      updated++;
    }
    return { updated, missing };
  },
});

/** Creates a category with groups. Each item either links an existing
    product (by slug) or creates a new one. Safe to re-run: an existing
    category gets missing groups and links added, nothing is duplicated. */
export const setupCategory = internalMutation({
  args: {
    category: v.object({
      slug: v.string(), name: v.string(), shortName: v.string(), tagline: v.string(),
      color: v.string(), tint: v.string(), heroShape: v.string(),
    }),
    groups: v.array(v.object({
      name: v.string(),
      items: v.array(v.object({
        slug: v.string(),
        name: v.string(),
        description: v.string(),
        mockupShape: v.string(),
        details: v.optional(detailsInput),
      })),
    })),
  },
  returns: v.object({ created: v.number(), linked: v.number() }),
  handler: async (ctx, { category, groups }) => {
    let cat = await ctx.db.query("categories").withIndex("by_slug", (q) => q.eq("slug", category.slug)).unique();
    if (!cat) {
      const cats = await ctx.db.query("categories").take(50);
      const id = await ctx.db.insert("categories", {
        ...category, imageId: null, isActive: true,
        sortOrder: cats.reduce((m, c) => Math.max(m, c.sortOrder), -1) + 1,
      });
      cat = (await ctx.db.get(id))!;
    }
    const existingGroups = await ctx.db.query("groups").withIndex("by_categoryId_and_sortOrder", (q) => q.eq("categoryId", cat._id)).take(50);
    const [lastProduct] = await ctx.db.query("products").order("desc").take(1);
    let productOrder = (lastProduct?.sortOrder ?? -1) + 1;
    let created = 0, linked = 0;
    for (const [gi, g] of groups.entries()) {
      const groupId = existingGroups.find((x) => x.name === g.name)?._id
        ?? await ctx.db.insert("groups", { categoryId: cat._id, name: g.name, sortOrder: gi });
      const links = await ctx.db.query("productGroups").withIndex("by_groupId_and_sortOrder", (q) => q.eq("groupId", groupId)).take(300);
      for (const [pi, item] of g.items.entries()) {
        let p = await bySlug(ctx, item.slug);
        if (!p) {
          const id = await ctx.db.insert("products", {
            slug: item.slug, name: item.name, description: item.description, badge: null,
            mockupShape: item.mockupShape, imageIds: [], isFeatured: false, isActive: true, sortOrder: productOrder++,
            ...(item.details ? {
              specs: item.details.specs, features: item.details.features,
              variants: item.details.variants.map((x) => ({ ...x, imageId: null })),
            } : {}),
          });
          p = (await ctx.db.get(id))!;
          created++;
        }
        const pid = p._id;
        if (links.some((l) => l.productId === pid)) continue;
        const elsewhere = await ctx.db.query("productGroups").withIndex("by_productId", (q) => q.eq("productId", pid)).take(1);
        await ctx.db.insert("productGroups", { productId: pid, groupId, isPrimary: elsewhere.length === 0, sortOrder: pi });
        linked++;
      }
    }
    return { created, linked };
  },
});

/* ---------- variant photos ---------- */

const STYLE =
  "Professional photorealistic product photography on a clean light studio background, soft natural light, sharp focus, high detail, no people. Absolutely no text, no letters, no numbers, no logos, no writing of any kind anywhere in the image.";

export const variantsWithoutPhotos = internalQuery({
  args: {},
  returns: v.array(v.object({ productId: v.id("products"), product: v.string(), variant: v.string(), desc: v.string() })),
  handler: async (ctx) => {
    const products = await ctx.db.query("products").take(1000);
    const out = [];
    for (const p of products) {
      if (!p.isActive) continue;
      for (const x of p.variants ?? []) if (!x.imageId) out.push({ productId: p._id, product: p.name, variant: x.name, desc: x.desc });
    }
    return out;
  },
});

export const attachVariantImage = internalMutation({
  args: { productId: v.id("products"), variant: v.string(), storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { productId, variant, storageId }) => {
    const p = await ctx.db.get(productId);
    const i = p?.variants?.findIndex((x) => x.name === variant) ?? -1;
    if (!p?.variants || i < 0) { await ctx.storage.delete(storageId); return null; }
    const old = p.variants[i].imageId;
    const variants = p.variants.map((x, j) => (j === i ? { ...x, imageId: storageId } : x));
    await ctx.db.patch(productId, { variants });
    await deleteIfUnused(ctx, [old]);
    return null;
  },
});

/** Makes photos for variants without one, a batch at a time. When the daily
    image allowance runs out it continues just after the reset, for up to a
    week. Start it with: npx convex run catalogDetails:variantPhotosUntilDone */
export const variantPhotosUntilDone = internalAction({
  args: { day: v.optional(v.number()) },
  returns: v.string(),
  handler: async (ctx, { day = 1 }): Promise<string> => {
    const todo: { productId: Id<"products">; product: string; variant: string; desc: string }[] =
      await ctx.runQuery(internal.catalogDetails.variantsWithoutPhotos, {});
    let made = 0;
    let fails = 0;
    for (const t of todo.slice(0, 24)) { // stays inside the 10-minute action limit
      // the variant name with its product for context; the description is left
      // out because image models paint its words onto the product as garbled text
      const subject = t.variant.toLowerCase().includes(t.product.toLowerCase().split(" ")[0]) ? t.variant : `${t.variant} (${t.product})`;
      try {
        const bytes = await runPhotoModel(`${STYLE} Subject: ${subject.toLowerCase()}, as made by a print and branding shop. Any printed surface shows only bold colourful abstract shapes and blank space.`);
        const storageId = await ctx.storage.store(new Blob([bytes], { type: sniffType(bytes) }));
        await ctx.runMutation(internal.catalogDetails.attachVariantImage, { productId: t.productId, variant: t.variant, storageId });
        made++;
      } catch (e) {
        if (isQuotaError(e)) {
          if (day >= 7) return `Stopped after 7 days, ${todo.length - made} left.`;
          const reset = new Date();
          reset.setUTCHours(24, 10, 0, 0); // 00:10 UTC = just after the 4am Dubai reset
          await ctx.scheduler.runAt(reset, internal.catalogDetails.variantPhotosUntilDone, { day: day + 1 });
          return `${made} made today, ${todo.length - made} left. Continues ${reset.toISOString()}.`;
        }
        if (++fails >= 5) return `${made} made, stopped after repeated errors: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    const left = todo.length - made;
    if (left > 0 && made > 0) await ctx.scheduler.runAfter(0, internal.catalogDetails.variantPhotosUntilDone, { day });
    return `${made} made, ${left} left${left ? " (next batch scheduled)" : ""}.`;
  },
});

/* ---------- extra photos for products without options ---------- */

// each extra view is a different shot of the same product, for the thumbnail strip
const VIEWS = [
  "close-up macro detail of the material, edges and finish",
  "styled flat lay on a clean light desk with a few related items, top-down view",
  "in use in a real everyday business setting, hands allowed but no faces",
];

export const productsNeedingViews = internalQuery({
  args: { slugs: v.array(v.string()), target: v.number() },
  returns: v.array(v.object({ id: v.id("products"), name: v.string(), have: v.number() })),
  handler: async (ctx, { slugs, target }) => {
    const out = [];
    for (const slug of slugs) {
      const p = await bySlug(ctx, slug);
      // only once the main photo exists, so it stays first
      if (p?.isActive && p.imageIds.length >= 1 && p.imageIds.length < target && !(p.variants ?? []).length)
        out.push({ id: p._id, name: p.name, have: p.imageIds.length });
    }
    return out;
  },
});

export const appendProductImage = internalMutation({
  args: { productId: v.id("products"), storageId: v.id("_storage"), target: v.number() },
  returns: v.null(),
  handler: async (ctx, { productId, storageId, target }) => {
    const p = await ctx.db.get(productId);
    if (!p || p.imageIds.length >= target) { await ctx.storage.delete(storageId); return null; }
    await ctx.db.patch(productId, { imageIds: [...p.imageIds, storageId] });
    return null;
  },
});

/** Adds extra photos (detail, flat lay, in use) until each listed product
    has `target` photos. Continues after the daily allowance resets.
      npx convex run catalogDetails:extraViewsUntilDone "$(cat scripts/catalog-details/views.json)" */
export const extraViewsUntilDone = internalAction({
  args: { slugs: v.array(v.string()), target: v.number(), day: v.optional(v.number()) },
  returns: v.string(),
  handler: async (ctx, { slugs, target, day = 1 }): Promise<string> => {
    const todo: { id: Id<"products">; name: string; have: number }[] =
      await ctx.runQuery(internal.catalogDetails.productsNeedingViews, { slugs, target });
    let made = 0;
    let fails = 0;
    for (const t of todo.slice(0, 12)) {
      for (let have = t.have; have < target; have++) {
        const view = VIEWS[(have - 1) % VIEWS.length];
        try {
          const bytes = await runPhotoModel(`${STYLE.replace("no people. ", "")} Subject: ${t.name.toLowerCase()}, as made by a print and branding shop, ${view}. Any printed surface shows only bold colourful abstract shapes and blank space.`);
          const storageId = await ctx.storage.store(new Blob([bytes], { type: sniffType(bytes) }));
          await ctx.runMutation(internal.catalogDetails.appendProductImage, { productId: t.id, storageId, target });
          made++;
        } catch (e) {
          if (isQuotaError(e)) {
            if (day >= 7) return `Stopped after 7 days.`;
            const reset = new Date();
            reset.setUTCHours(24, 20, 0, 0);
            await ctx.scheduler.runAt(reset, internal.catalogDetails.extraViewsUntilDone, { slugs, target, day: day + 1 });
            return `${made} made today. Continues ${reset.toISOString()}.`;
          }
          if (++fails >= 5) return `${made} made, stopped after repeated errors: ${e instanceof Error ? e.message : String(e)}`;
          break; // next product
        }
      }
    }
    if (todo.length > 12 && made > 0) await ctx.scheduler.runAfter(0, internal.catalogDetails.extraViewsUntilDone, { slugs, target, day });
    return `${made} made; ${Math.max(0, todo.length - 12)} products queued for the next batch.`;
  },
});

/* ---------- supplied photos (our print partner's product photos) ---------- */

/** Stops the variant-photo and extra-view jobs (pending and running runs). */
export const stopPhotoJobs = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const jobs = await ctx.db.system.query("_scheduled_functions").order("desc").take(300);
    let n = 0;
    for (const j of jobs) {
      if (/variantPhotosUntilDone|extraViewsUntilDone/.test(j.name) && (j.state.kind === "pending" || j.state.kind === "inProgress")) {
        await ctx.scheduler.cancel(j._id);
        n++;
      }
    }
    return n;
  },
});

export const productIdBySlug = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.id("products"), v.null()),
  handler: async (ctx, { slug }) => (await bySlug(ctx, slug))?._id ?? null,
});

/** Replaces a product's photos, deleting the old files. */
export const replaceProductImages = internalMutation({
  args: { productId: v.id("products"), storageIds: v.array(v.id("_storage")) },
  returns: v.null(),
  handler: async (ctx, { productId, storageIds }) => {
    const p = await ctx.db.get(productId);
    if (!p) { await Promise.all(storageIds.map((id) => ctx.storage.delete(id))); return null; }
    await ctx.db.patch(productId, { imageIds: storageIds });
    await deleteIfUnused(ctx, p.imageIds.filter((id) => !storageIds.includes(id)));
    return null;
  },
});

/** Downloads supplied photos and attaches them: variant photos by name, and
    `images` (when given) replace the product's own photos. CLI only:
    npx convex run catalogDetails:importPhotos "$(cat scripts/catalog-details/photos-1.json)" */
export const importPhotos = internalAction({
  args: {
    items: v.array(v.object({
      slug: v.string(),
      images: v.array(v.string()),
      variants: v.array(v.object({ name: v.string(), url: v.string() })),
    })),
  },
  returns: v.object({ stored: v.number(), failed: v.array(v.string()) }),
  handler: async (ctx, { items }) => {
    let stored = 0;
    const failed: string[] = [];
    const store = async (url: string): Promise<Id<"_storage">> => {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) throw new Error(`not an image (${blob.type})`);
      stored++;
      return await ctx.storage.store(blob);
    };
    for (const it of items) {
      const productId: Id<"products"> | null = await ctx.runQuery(internal.catalogDetails.productIdBySlug, { slug: it.slug });
      if (!productId) { failed.push(`${it.slug}: no such product`); continue; }
      for (const x of it.variants) {
        try {
          const storageId = await store(x.url);
          await ctx.runMutation(internal.catalogDetails.attachVariantImage, { productId, variant: x.name, storageId });
        } catch (e) { failed.push(`${it.slug} / ${x.name}: ${e instanceof Error ? e.message : String(e)}`); }
      }
      const ids: Id<"_storage">[] = [];
      for (const url of it.images) {
        try { ids.push(await store(url)); } catch (e) { failed.push(`${it.slug} photo: ${e instanceof Error ? e.message : String(e)}`); }
      }
      if (ids.length) await ctx.runMutation(internal.catalogDetails.replaceProductImages, { productId, storageIds: ids });
    }
    return { stored, failed };
  },
});

export const categoryIdBySlug = internalQuery({
  args: { slug: v.string() },
  returns: v.union(v.id("categories"), v.null()),
  handler: async (ctx, { slug }) =>
    (await ctx.db.query("categories").withIndex("by_slug", (q) => q.eq("slug", slug)).unique())?._id ?? null,
});

/** Sets a category's cover (home cards, menu) from a supplied photo URL:
    npx convex run --prod catalogDetails:setCategoryCoverFromUrl '{"slug":"signboards","url":"https://…"}' */
export const setCategoryCoverFromUrl = internalAction({
  args: { slug: v.string(), url: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { slug, url }): Promise<boolean> => {
    const categoryId: Id<"categories"> | null = await ctx.runQuery(internal.catalogDetails.categoryIdBySlug, { slug });
    if (!categoryId) return false;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130 Safari/537.36" } });
    const blob = await res.blob();
    if (!res.ok || !blob.type.startsWith("image/")) throw new Error(`Not an image: HTTP ${res.status} ${blob.type}`);
    const storageId = await ctx.storage.store(blob);
    await ctx.runMutation(internal.catalogSeeds.attachImage, { storageId, productId: null, categoryId });
    return true;
  },
});

/** Every stored file with its size and what uses it, for photo clean-up and
    re-encoding. CLI only: npx convex run catalogDetails:photoAudit */
export const photoAudit = internalQuery({
  args: {},
  returns: v.object({
    files: v.array(v.object({ id: v.id("_storage"), size: v.number(), type: v.string(), sha256: v.string(), url: v.union(v.string(), v.null()), usedBy: v.array(v.string()) })),
    products: v.array(v.object({ slug: v.string(), images: v.number(), variants: v.number() })),
  }),
  handler: async (ctx) => {
    const used = new Map<string, string[]>();
    const mark = (id: Id<"_storage"> | null | undefined, by: string) => {
      if (!id) return;
      used.set(id, [...(used.get(id) ?? []), by]);
    };
    const products = [];
    for await (const p of ctx.db.query("products")) {
      p.imageIds.forEach((id, i) => mark(id, `product:${p.slug}:${i}`));
      (p.variants ?? []).forEach((x) => mark(x.imageId, `variant:${p.slug}:${x.name}`));
      if (p.isActive) products.push({ slug: p.slug, images: p.imageIds.length, variants: (p.variants ?? []).length });
    }
    for await (const c of ctx.db.query("categories")) mark(c.imageId, `category:${c.slug}`);
    for await (const m of ctx.db.query("mockups")) mark(m.storageId, `mockup:${m._id}`);
    const files = [];
    for await (const f of ctx.db.system.query("_storage")) {
      files.push({ id: f._id, size: f.size, type: f.contentType ?? "", sha256: f.sha256, url: await ctx.storage.getUrl(f._id), usedBy: used.get(f._id) ?? [] });
    }
    return { files, products };
  },
});

/** Points every product, type and category photo that uses `from` at `to`
    instead, then deletes `from`. Used to merge duplicate files and to swap in
    smaller copies. CLI only: npx convex run catalogDetails:repointFiles '{"pairs":[…]}' */
export const repointFiles = internalMutation({
  args: { pairs: v.array(v.object({ from: v.id("_storage"), to: v.id("_storage") })) },
  returns: v.object({ updated: v.number(), deleted: v.number() }),
  handler: async (ctx, { pairs }) => {
    const map = new Map<Id<"_storage">, Id<"_storage">>(pairs.map((x) => [x.from, x.to]));
    const swap = <T extends Id<"_storage"> | null | undefined>(id: T) => (id && map.has(id) ? map.get(id)! : id);
    let updated = 0;
    for await (const p of ctx.db.query("products")) {
      const imageIds = [...new Set(p.imageIds.map((id) => swap(id)!))];
      const variants = p.variants?.map((x) => ({ ...x, imageId: swap(x.imageId) ?? null }));
      const changed = imageIds.join() !== p.imageIds.join()
        || (variants ?? []).some((x, i) => x.imageId !== p.variants![i].imageId);
      if (changed) { await ctx.db.patch(p._id, { imageIds, variants }); updated++; }
    }
    for await (const c of ctx.db.query("categories")) {
      if (c.imageId && map.has(c.imageId)) { await ctx.db.patch(c._id, { imageId: map.get(c.imageId)! }); updated++; }
    }
    let deleted = 0;
    for (const from of map.keys()) {
      if (await ctx.db.system.get("_storage", from)) { await ctx.storage.delete(from); deleted++; }
    }
    return { updated, deleted };
  },
});

/** Deletes stored files that nothing uses (checked again here). CLI only. */
export const deleteUnusedFiles = internalMutation({
  args: { ids: v.array(v.id("_storage")) },
  returns: v.number(),
  handler: async (ctx, { ids }) => {
    const used = new Set<string>();
    for await (const p of ctx.db.query("products")) {
      p.imageIds.forEach((id) => used.add(id));
      (p.variants ?? []).forEach((x) => x.imageId && used.add(x.imageId));
    }
    for await (const c of ctx.db.query("categories")) if (c.imageId) used.add(c.imageId);
    for await (const m of ctx.db.query("mockups")) used.add(m.storageId);
    let n = 0;
    for (const id of ids) {
      if (used.has(id) || !(await ctx.db.system.get("_storage", id))) continue;
      await ctx.storage.delete(id);
      n++;
    }
    return n;
  },
});
