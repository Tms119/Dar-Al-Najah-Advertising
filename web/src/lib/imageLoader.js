const WIDTHS = [96, 256, 480, 960, 1440];

function pickWidth(w) {
  for (const bucket of WIDTHS) if (w <= bucket) return bucket;
  return WIDTHS[WIDTHS.length - 1];
}

export default function imageLoader({ src, width }) {
  const m = typeof src === 'string' && src.match(/\/api\/storage\/([0-9a-f-]{16,64})$/i);
  if (m) return `/api/img/${m[1]}?w=${pickWidth(width)}`;
  return src;
}

/** Rewrites Convex storage URLs to cached sized WebP thumbnails via /api/img. */
export const thumbUrl = (src, width = 96) => (src ? imageLoader({ src, width }) : src);
