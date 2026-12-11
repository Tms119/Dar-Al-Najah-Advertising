import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { cleanCopy } from "./lib/copy";
import { deleteIfUnused } from "./lib/files";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

/** One-time copy clean-up (no dashes / hyphenated marketing words) for data
 *  already in the database. Idempotent: safe to run again.
 *  npx convex run maintenance:cleanCopy --prod */
export const cleanCopy_ = internalMutation({
  args: {},
  returns: v.object({ products: v.number(), categories: v.number() }),
  handler: async (ctx) => {
    let products = 0;
    let categories = 0;
    for (const p of await ctx.db.query("products").take(1000)) {
      const description = cleanCopy(p.description);
      if (description !== p.description) {
        await ctx.db.patch(p._id, { description });
        products++;
      }
    }
    for (const c of await ctx.db.query("categories").take(100)) {
      const tagline = cleanCopy(c.tagline);
      if (tagline !== c.tagline) {
        await ctx.db.patch(c._id, { tagline });
        categories++;
      }
    }
    return { products, categories };
  },
});
export { cleanCopy_ as cleanCopy };

/** Read-only health check of the catalogue data.
 *  npx convex run maintenance:integrity --prod */
export const integrity = internalQuery({
  args: {},
  handler: async (ctx) => {
    const products = await ctx.db.query("products").take(2000);
    const categories = await ctx.db.query("categories").take(200);
    const groups = await ctx.db.query("groups").take(1000);
    const links = await ctx.db.query("productGroups").take(5000);
    const pIds = new Set(products.map((p) => p._id as string));
    const gIds = new Set(groups.map((g) => g._id as string));
    const cIds = new Set(categories.map((c) => c._id as string));
    const slugCount = new Map<string, number>();
    products.forEach((p) => slugCount.set(p.slug, (slugCount.get(p.slug) ?? 0) + 1));
    const linked = new Set(links.map((l) => l.productId as string));
    const primaryCount = new Map<string, number>();
    links.forEach((l) => l.isPrimary && primaryCount.set(l.productId, (primaryCount.get(l.productId) ?? 0) + 1));
    const dash = /[—–]/;
    return {
      counts: { products: products.length, active: products.filter((p) => p.isActive).length, categories: categories.length, groups: groups.length, links: links.length },
      duplicateSlugs: [...slugCount].filter(([, n]) => n > 1).map(([s]) => s),
      productsWithNoMenuGroup: products.filter((p) => !linked.has(p._id)).map((p) => p.slug),
      productsWithoutOnePrimary: products.filter((p) => linked.has(p._id) && primaryCount.get(p._id) !== 1).map((p) => p.slug),
      linksToMissingProduct: links.filter((l) => !pIds.has(l.productId)).length,
      linksToMissingGroup: links.filter((l) => !gIds.has(l.groupId)).length,
      groupsWithMissingCategory: groups.filter((g) => !cIds.has(g.categoryId)).length,
      copyWithDashes: [
        ...products.filter((p) => dash.test(p.description)).map((p) => p.slug),
        ...categories.filter((c) => dash.test(c.tagline)).map((c) => `category:${c.slug}`),
      ],
    };
  },
});

/** Signs every account out on every device: revokes all sign-in sessions.
 *  Revoked sessions stop working at once (each request checks its session).
 *  npx convex run maintenance:signOutEveryone --prod */
export const signOutEveryone = internalMutation({
  args: {},
  returns: v.object({ users: v.number(), sessions: v.number() }),
  handler: async (ctx) => {
    let users = 0;
    let sessions = 0;
    for (const u of await ctx.db.query("users").take(1000)) {
      const list = await ctx.runQuery(components.auth.public.listSessions, { userId: u._id });
      if (!list.length) continue;
      const revoked = await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: list.map((s) => s.sessionId) });
      users++;
      sessions += revoked.length;
    }
    return { users, sessions };
  },
});

const RANGE_ORDERS: Record<string, string[]> = {
  flyers: ["a4-flyers", "a5-flyers", "a6-flyers", "dl-flyers", "folded-flyers"],
  brochures: [
    "a3-size-single-or-double-side-brochures",
    "single-fold-a4-size-landscape-brochures",
    "a4-folded-to-a5",
    "single-fold-brochures",
    "tri-fold-brochures",
    "gate-fold-brochures",
  ],
};

const SPEC_SIZE_ORDERS: Record<string, string[]> = {
  envelope: ["A4 Size (Envelope-03)", "A5 Size (Envelope-07)", "DL Size (Envelope-011)"],
  "invoice-book": ["A4, A5, A6, DL"],
  "ready-made-paper-bags": [
    "30 x 39 x 10 cm (A3)",
    "25 x 31 x 9 cm (A4)",
    "20 x 25 x 9 cm (A5)",
    "14 x 18 x 7 cm (A6)",
    "12 x 14 x 6 cm (A7)",
  ],
};

async function bySlug(ctx: MutationCtx, slug: string) {
  return await ctx.db.query("products").withIndex("by_slug", (q) => q.eq("slug", slug)).unique();
}

/** Remove duplicate Leaflet product (keeping Flyers only) and put A4 → A5 → A6…
 *  size variants and specs in order. Idempotent.
 *  npx convex run maintenance:cleanupFlyersAndOrder --prod */
export const cleanupFlyersAndOrder = internalMutation({
  args: {},
  returns: v.object({
    leafletRemoved: v.string(),
    reorderedRanges: v.array(v.string()),
    reorderedSpecs: v.array(v.string()),
  }),
  handler: async (ctx) => {
    let leafletRemoved = "already_absent";
    const leaflet = await bySlug(ctx, "leaflet");
    if (leaflet) {
      const links = await ctx.db
        .query("productGroups")
        .withIndex("by_productId", (q) => q.eq("productId", leaflet._id))
        .take(50);
      await Promise.all(links.map((l) => ctx.db.delete(l._id)));

      let usedInInvoice = false;
      for await (const inv of ctx.db.query("invoices")) {
        if (inv.items.some((it) => it.productId === leaflet._id)) {
          usedInInvoice = true;
          break;
        }
      }
      if (usedInInvoice) {
        await ctx.db.patch(leaflet._id, { isActive: false, rangeIds: [] });
        leafletRemoved = "deactivated";
      } else {
        await ctx.db.delete(leaflet._id);
        await deleteIfUnused(ctx, [...leaflet.imageIds, ...(leaflet.variants ?? []).map((x) => x.imageId)]);
        leafletRemoved = "deleted";
      }
    }

    const reorderedRanges: string[] = [];
    for (const [slug, orderedSlugs] of Object.entries(RANGE_ORDERS)) {
      const range = await bySlug(ctx, slug);
      if (!range?.rangeIds?.length) continue;
      const rank = new Map(orderedSlugs.map((s, i) => [s, i]));
      const docs = await Promise.all(range.rangeIds.map((id) => ctx.db.get(id)));
      const slugOf = new Map<Id<"products">, string>();
      docs.forEach((d, i) => { if (d) slugOf.set(range.rangeIds![i], d.slug); });
      const next = [...range.rangeIds].sort((a, b) => {
        const ra = rank.get(slugOf.get(a) ?? "") ?? 999;
        const rb = rank.get(slugOf.get(b) ?? "") ?? 999;
        return ra - rb;
      });
      if (next.some((id, i) => id !== range.rangeIds![i])) {
        await ctx.db.patch(range._id, { rangeIds: next });
        reorderedRanges.push(slug);
      }
    }

    const reorderedSpecs: string[] = [];
    for (const [slug, values] of Object.entries(SPEC_SIZE_ORDERS)) {
      const p = await bySlug(ctx, slug);
      if (!p?.specs?.length) continue;
      let changed = false;
      const specs = p.specs.map((s) => {
        if (!/size/i.test(s.label)) return s;
        if (JSON.stringify(s.values) === JSON.stringify(values)) return s;
        changed = true;
        return { ...s, values };
      });
      if (changed) {
        await ctx.db.patch(p._id, { specs });
        reorderedSpecs.push(slug);
      }
    }

    return { leafletRemoved, reorderedRanges, reorderedSpecs };
  },
});
