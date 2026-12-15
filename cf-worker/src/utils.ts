export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const json = (body: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function text(raw: unknown, max: number, field: string, { required = false } = {}): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (required && !s) throw new HttpError(400, `${field} is required`);
  if (s.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return s;
}

export const requiredText = (raw: unknown, max: number, field: string) =>
  text(raw, max, field, { required: true });

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function checkSlug(raw: unknown): string {
  const slug = typeof raw === "string" ? raw.trim() : "";
  if (!SLUG_RE.test(slug) || slug.length > 80) {
    throw new HttpError(400, "Slug may only contain lowercase letters, numbers and single dashes");
  }
  return slug;
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mediaUrl(origin: string, key: string | null | undefined): string | null {
  if (!key) return null;
  if (key.startsWith("http://") || key.startsWith("https://") || key.startsWith("/")) return key;
  return `${origin.replace(/\/$/, "")}/media/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export type SpecRow = { label: string; values: string[]; hidden?: boolean };
export type VariantRow = {
  name: string;
  group: string;
  desc: string;
  imageKey: string | null;
  specs: SpecRow[];
  features: string[];
};

export function cleanSpecs(raw: unknown): SpecRow[] {
  if (!Array.isArray(raw)) throw new HttpError(400, "Specifications must be a list");
  if (raw.length > 30) throw new HttpError(400, "Up to 30 specification rows per product");
  const seenLabels = new Set<string>();
  const out: SpecRow[] = [];
  for (const r of raw) {
    const row = r as { label?: unknown; values?: unknown; hidden?: unknown };
    const label = text(row?.label ?? "", 60, "Specification label");
    const rawVals = Array.isArray(row?.values) ? row.values : [];
    const values: string[] = [];
    const seenVals = new Set<string>();
    for (const v of rawVals) {
      const cleaned = text(v, 120, `${label || "Specification"} value`);
      if (!cleaned || seenVals.has(cleaned)) continue;
      seenVals.add(cleaned);
      values.push(cleaned);
    }
    if (!label && !values.length) continue;
    if (!label) throw new HttpError(400, "Every specification row needs a label");
    if (!values.length) throw new HttpError(400, `Add at least one value for "${label}" or remove the row`);
    if (values.length > 50) throw new HttpError(400, `Up to 50 values for "${label}"`);
    const key = label.toLowerCase();
    if (seenLabels.has(key)) throw new HttpError(400, `Duplicate specification "${label}"`);
    seenLabels.add(key);
    out.push(row?.hidden ? { label, values, hidden: true } : { label, values });
  }
  return out;
}

export function cleanFeatures(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new HttpError(400, "Highlights must be a list");
  if (raw.length > 20) throw new HttpError(400, "Up to 20 highlights per product");
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const cleaned = text(item, 120, "Highlight");
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}
