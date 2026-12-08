"use node";

import { v } from "convex/values";
import sharp from "sharp";
import { internalAction } from "./_generated/server";

/* Re-encodes stored photos to smaller WebP files (longest side at most
   MAX_EDGE px). Reads the files inside Convex, so nothing is downloaded out
   of it. Returns the new files; the caller swaps them in with
   catalogDetails:repointFiles, which also deletes the old ones. CLI only:
     npx convex run photoShrink:shrink '{"ids":["kg2…", …]}' */
const MAX_EDGE = 1600;
const QUALITY = 78;

export const shrink = internalAction({
  args: { ids: v.array(v.id("_storage")) },
  returns: v.array(v.object({
    from: v.id("_storage"),
    to: v.union(v.id("_storage"), v.null()),
    before: v.number(),
    after: v.number(),
  })),
  handler: async (ctx, { ids }) => {
    const out = [];
    for (const id of ids) {
      const blob = await ctx.storage.get(id);
      if (!blob) { out.push({ from: id, to: null, before: 0, after: 0 }); continue; }
      const input = new Uint8Array(await blob.arrayBuffer());
      const small = await sharp(input)
        .rotate()
        .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: QUALITY, effort: 5 })
        .toBuffer();
      // keep the original when re-encoding doesn't save at least 15%
      if (small.length > input.length * 0.85) { out.push({ from: id, to: null, before: input.length, after: input.length }); continue; }
      const to = await ctx.storage.store(new Blob([new Uint8Array(small)], { type: "image/webp" }));
      out.push({ from: id, to, before: input.length, after: small.length });
    }
    return out;
  },
});
