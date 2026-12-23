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
        cachedData = { success: true, data: res.data };
        cachedAt = Date.now();
        return cachedData;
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
  cachedPromise = null;
  cachedAt = 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('tdmu_settings_updated'));
  }
}
