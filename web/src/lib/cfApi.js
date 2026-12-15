export const CF_API_URL = (process.env.CF_API_URL || '').replace(/\/$/, '');
export const CF_API_SECRET = process.env.CF_API_SECRET || '';

export async function cfFetch(path, init = {}) {
  if (!CF_API_URL) throw new Error('CF_API_URL is not configured');
  return fetch(`${CF_API_URL}${path}`, {
    ...init,
    cache: init.cache ?? 'no-store',
  });
}
