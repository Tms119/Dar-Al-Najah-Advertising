export const MAX_UPLOAD_MB = 8;

/** Returns an error message if the file can't be used as a photo, else null. */
export function checkImageFile(file) {
  if (!file.type.startsWith('image/')) return `${file.name} isn't an image`;
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return `${file.name} is over ${MAX_UPLOAD_MB} MB`;
  return null;
}

/** Downscales large raster images to max 1400px WebP in the browser so uploads
    stay tiny (<4.5 MB Vercel limit) and fast to serve from Cloudflare R2. */
async function compressImage(file) {
  if (file.type === 'image/svg+xml' || typeof document === 'undefined') return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 1400;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
    if (blob && (blob.size < file.size || scale < 1)) return blob;
    return file;
  } catch {
    return file;
  }
}

/** Uploads an image through /api/admin/upload to Cloudflare R2 and returns its media key. */
export async function uploadToMedia(file) {
  const payload = await compressImage(file);
  const type = payload.type || file.type || 'image/webp';
  const res = await fetch('/api/admin/upload', {
    method: 'POST',
    headers: { 'Content-Type': type },
    body: payload,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data.id;
}
