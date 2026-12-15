/** User-facing text for a failed API call. */
export function errorMessage(e, fallback = 'Something went wrong. Please try again.') {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === 'string' && e) return e;
  return fallback;
}
