// All callers append /api paths to this origin.
export function apiOrigin() {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!raw && process.env.NODE_ENV !== 'production') return 'http://localhost:4000';
  if (!raw) throw new Error('API address is missing.');
  const url = new URL(raw);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const test = process.env.NEXT_PUBLIC_ECOTRACK_TEST === '1';
  if (url.username || url.password || url.search || url.hash ||
      !/^\/(api\/?)?$/.test(url.pathname) ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      (local && process.env.NODE_ENV === 'production' && !test)) {
    throw new Error('Invalid API address. Check the configured HTTPS origin.');
  }
  return url.origin;
}
