/* Shared catalogue search and fuzzy "similar products" fallback. */

const norm = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');

function wordVariants(w) {
  const out = [w];
  if (w.length >= 4 && w.endsWith('ies')) out.push(`${w.slice(0, -3)}y`);
  if (w.length >= 4 && w.endsWith('es')) out.push(w.slice(0, -2));
  if (w.length >= 4 && w.endsWith('s')) out.push(w.slice(0, -1));
  if (w.length >= 3 && !w.endsWith('s')) out.push(`${w}s`);
  return out;
}

function bigrams(str) {
  const set = new Set();
  for (let i = 0; i < str.length - 1; i++) set.add(str.slice(i, i + 2));
  return set;
}

function dice(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const sa = bigrams(a);
  const sb = bigrams(b);
  let hit = 0;
  for (const g of sa) if (sb.has(g)) hit++;
  return (2 * hit) / (sa.size + sb.size);
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = next;
    }
  }
  return dp[b.length];
}

function itemSearchText(item) {
  const groups = item.in?.map((x) => `${x.c} ${x.g}`) ?? [];
  return [item.name, item.categoryName, item.group, item.desc, ...groups].filter(Boolean).join(' ');
}

/** Combine top-level products and range types into one searchable list. */
export function hydrateSearchItems(products = [], types = []) {
  const byId = new Map(products.map((x) => [x.id, x]));
  return [
    ...products,
    ...types.map((t) => {
      const r = byId.get(t.range);
      return {
        ...t,
        category: r?.category ?? '',
        categoryName: r?.name ?? '',
        color: r?.color,
        tint: r?.tint,
        shape: r?.shape,
        in: r?.in ?? [],
        featured: false,
      };
    }),
  ];
}

/** Match items where every query word matches the item text (or compact form).
 *  Returns null when the query is blank. */
export function searchItems(items, query) {
  const nq = norm(query);
  if (!nq) return null;
  const words = nq.split(' ').filter(Boolean);
  const cq = compact(query);

  const hits = items.filter((item) => {
    const text = norm(itemSearchText(item));
    const cText = compact(itemSearchText(item));
    if (cq.length >= 3 && cText.includes(cq)) return true;
    return words.every((w) => wordVariants(w).some((v) => text.includes(v) || (v.length >= 3 && cText.includes(v))));
  });

  return hits
    .map((item, idx) => {
      const nName = norm(item.name);
      let rank = 0;
      if (nName === nq) rank += 100;
      else if (nName.startsWith(nq)) rank += 60;
      else if (nName.includes(nq)) rank += 30;
      if (item.featured) rank += 5;
      return { item, rank, idx };
    })
    .sort((a, b) => b.rank - a.rank || a.idx - b.idx)
    .map((x) => x.item);
}

function tokenSimilarity(qw, targetWords) {
  const qVars = wordVariants(qw);
  let best = 0;
  for (const tw of targetWords) {
    if (qVars.some((v) => tw === v)) return 1;
    if (qw.length >= 3 && tw.length >= 3 && (tw.startsWith(qw) || qw.startsWith(tw))) best = Math.max(best, 0.72);
    const d = dice(qw, tw);
    if (d >= 0.45) best = Math.max(best, d * 0.85);
    if (qw.length >= 4 && tw.length >= 4) {
      const dist = editDistance(qw, tw);
      const maxDist = Math.max(qw.length, tw.length) >= 7 ? 2 : 1;
      if (dist <= maxDist) best = Math.max(best, 0.78 - dist * 0.12);
    }
  }
  return best;
}

/** Return closest similar products (falling back to featured items) when search yields none. */
export function findSimilarItems(items, query, limit = 6) {
  const nq = norm(query);
  const qWords = nq.split(' ').filter((w) => w.length >= 2);
  const keyOf = (x) => x.id ?? x.slug;

  const scored = qWords.length
    ? items
        .map((item, idx) => {
          const nameWords = norm(item.name).split(' ').filter(Boolean);
          const metaWords = norm([item.group, item.categoryName, item.desc].filter(Boolean).join(' ')).split(' ').filter(Boolean);
          let score = 0;
          let matchedName = 0;
          for (const qw of qWords) {
            const ns = tokenSimilarity(qw, nameWords);
            if (ns >= 0.7) matchedName++;
            score += ns * 40;
            score += tokenSimilarity(qw, metaWords) * 18;
          }
          if (nameWords.length) score += (matchedName / nameWords.length) * 8;
          const nameDice = dice(nq, norm(item.name));
          if (nameDice >= 0.35) score += nameDice * 20;
          if (score > 0) {
            if (item.featured) score += 2;
            if (item.image) score += 1;
          }
          return { item, score, idx };
        })
        .filter((x) => x.score >= 12)
        .sort((a, b) => b.score - a.score || a.idx - b.idx)
        .map((x) => x.item)
    : [];

  const picked = [];
  const seen = new Set();
  const add = (x) => {
    const k = keyOf(x);
    if (seen.has(k)) return;
    seen.add(k);
    picked.push(x);
  };

  for (const x of scored) {
    if (picked.length >= limit) break;
    add(x);
  }

  // If few or no close matches, top up with featured products (with images first)
  const target = scored.length > 0 ? Math.min(limit, Math.max(picked.length, 4)) : limit;
  if (picked.length < target) {
    const pool = [...items].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (b.image ? 1 : 0) - (a.image ? 1 : 0));
    for (const x of pool) {
      if (picked.length >= target) break;
      add(x);
    }
  }

  return picked;
}
