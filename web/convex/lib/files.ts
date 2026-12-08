import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/* Photos can be shared: duplicates were merged into one file, and a type
   and its range can show the same picture. So a file is only deleted once
   nothing points at it any more. Call after saving the change. */
export async function deleteIfUnused(ctx: MutationCtx, ids: Iterable<Id<"_storage"> | null | undefined>) {
  const wanted = new Set([...ids].filter((x): x is Id<"_storage"> => !!x));
  if (!wanted.size) return 0;
  const used = new Set<string>();
  for await (const p of ctx.db.query("products")) {
    for (const id of p.imageIds) if (wanted.has(id)) used.add(id);
    for (const x of p.variants ?? []) if (x.imageId && wanted.has(x.imageId)) used.add(x.imageId);
  }
  for await (const c of ctx.db.query("categories")) if (c.imageId && wanted.has(c.imageId)) used.add(c.imageId);
  for await (const m of ctx.db.query("mockups")) if (wanted.has(m.storageId)) used.add(m.storageId);
  let n = 0;
  for (const id of wanted) {
    if (used.has(id) || !(await ctx.db.system.get("_storage", id))) continue;
    await ctx.storage.delete(id);
    n++;
  }
  return n;
}
