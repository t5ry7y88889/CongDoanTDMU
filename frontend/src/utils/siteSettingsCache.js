let cachedPromise = null;
let cachedData = null;
let cachedAt = 0;
const TTL_MS = 60 * 1000;

export function getSiteSettings() {
  const now = Date.now();
  if (cachedData && now - cachedAt < TTL_MS) {
    return Promise.resolve(cachedData);
  }
  if (cachedPromise) {
    return cachedPromise;
  }
  cachedPromise = fetch('/api/settings')
    .then((r) => r.json())
    .then((res) => {
      if (res && res.success && res.data) {
        cachedData = res.data;
        cachedAt = Date.now();
      }
      return res;
    })
    .finally(() => {
      cachedPromise = null;
    });
  return cachedPromise;
}

export function invalidateSiteSettingsCache() {
  cachedData = null;
  cachedAt = 0;
}
