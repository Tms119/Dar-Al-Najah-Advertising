import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { slugify } from "./seedData";

/* One-off move from "a product with types" to "a range of products": each
   type of e.g. Business Cards becomes a product of its own (own page, specs,
   choices), listed on the Business Cards page through rangeIds. CLI only:
     npx convex run ranges:dumpProducts > backup.json    (backup first)
     npx convex run ranges:splitTypes '{"dryRun":true}'  (see the plan)
     npx convex run ranges:splitTypes '{"dryRun":false}' */

/** Every product document, for a backup before changing them. */
export const dumpProducts = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("products").take(2000),
});

type Spec = { label: string; values: string[] };
const mergeSpecs = (first: Spec[], then: Spec[]) => {
  const seen = new Set(first.map((s) => s.label.toLowerCase()));
  return [...first, ...then.filter((s) => !seen.has(s.label.toLowerCase()))];
};
const mergeList = (a: string[], b: string[]) => [...new Set([...a, ...b])];

export const splitTypes = internalMutation({
  args: { dryRun: v.boolean() },
  returns: v.object({
    ranges: v.number(),
    created: v.array(v.string()),
    shared: v.array(v.string()),
    linkedExisting: v.array(v.string()),
  }),
  handler: async (ctx, { dryRun }) => {
    const all = await ctx.db.query("products").take(2000);
    const families = all
      .filter((p) => p.isActive && !p.parentId && (p.variants?.length ?? 0) >= 2)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const bySlug = new Map<string, Doc<"products"> | { _id: Id<"products"> | null; parentId: string; slug: string }>(all.map((p) => [p.slug, p]));
    const created: string[] = [];
    const shared: string[] = [];
    const linkedExisting: string[] = [];

    for (const f of families) {
      const rangeIds: Id<"products">[] = [];
      for (const x of f.variants ?? []) {
        let slug = slugify(x.name);
        if (slug === f.slug) slug = `${slug}-type`;
        const hit = bySlug.get(slug);
        if (hit) {
          if (hit.parentId) shared.push(`${f.slug} ← ${slug}`); // made for an earlier range: list it here too
          else linkedExisting.push(`${f.slug} ← ${slug}`); // a menu product of its own: list it in the range
          if (hit._id && !rangeIds.includes(hit._id)) rangeIds.push(hit._id);
          continue;
        }
        created.push(`${f.slug} → ${slug}`);
        if (dryRun) { bySlug.set(slug, { _id: null, parentId: f._id, slug }); continue; }
        const id = await ctx.db.insert("products", {
          slug,
          name: x.name,
          description: x.desc.trim() || f.description,
          badge: null,
          mockupShape: f.mockupShape,
          imageIds: x.imageId ? [x.imageId] : [],
          isFeatured: false,
          isActive: true,
          sortOrder: f.sortOrder,
          specs: mergeSpecs(x.specs, f.specs ?? []),
          features: mergeList(x.features, f.features ?? []),
          variants: [],
          parentId: f._id,
          rangeGroup: x.group,
        });
        rangeIds.push(id);
        bySlug.set(slug, { _id: id, parentId: f._id, slug });
      }
      if (!dryRun) await ctx.db.patch(f._id, { rangeIds, variants: [] });
    }
    return { ranges: families.length, created, shared, linkedExisting };
  },
});

/** Adds stored photos to products (matched by web address) as extra photos,
    skipping ones a product already has. CLI only:
    npx convex run ranges:addPhotos '{"items":[{"slug":"die-cut-stickers","storageId":"kg2…"}]}' */
export const addPhotos = internalMutation({
  args: { items: v.array(v.object({ slug: v.string(), storageId: v.id("_storage") })) },
  returns: v.object({ added: v.number(), skipped: v.array(v.string()) }),
  handler: async (ctx, { items }) => {
    let added = 0;
    const skipped: string[] = [];
    for (const { slug, storageId } of items) {
      const p = await ctx.db.query("products").withIndex("by_slug", (q) => q.eq("slug", slug)).unique();
      if (!p || !(await ctx.db.system.get("_storage", storageId))) { skipped.push(`${slug}: not found`); continue; }
      if (p.imageIds.includes(storageId)) { skipped.push(`${slug}: already has it`); continue; }
      if (p.imageIds.length >= 12) { skipped.push(`${slug}: already 12 photos`); continue; }
      await ctx.db.patch(p._id, { imageIds: [...p.imageIds, storageId] });
      added++;
    }
    return { added, skipped };
  },
});
