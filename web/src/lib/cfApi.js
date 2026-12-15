export const CF_API_URL = (process.env.CF_API_URL || '').replace(/\/$/, '');
export const CF_API_SECRET = process.env.CF_API_SECRET || '';

export async function cfFetch(path, init = {}) {
  if (!CF_API_URL) throw new Error('CF_API_URL is not configured');
  const headers = new Headers(init.headers);
  if (CF_API_SECRET && !headers.has('x-api-secret')) {
    headers.set('x-api-secret', CF_API_SECRET);
  }
  return fetch(`${CF_API_URL}${path}`, {
    ...init,
    headers,
    cache: init.cache ?? 'no-store',
  });
}
