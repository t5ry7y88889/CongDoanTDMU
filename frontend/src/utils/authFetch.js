/**
 * Tự động đính kèm Bearer JWT Token cho các yêu cầu API cùng nguồn (/api/*)
 * và xử lý phiên hết hạn một cách nhất quán trên toàn bộ ứng dụng.
 */

const STAFF_ROLES = new Set(['admin', 'editor', 'moderator', 'contributor', 'branch_leader']);

export function getStoredToken() {
  try {
    return localStorage.getItem('tdmu_token') || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('tdmu_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isStaffUser(user) {
  if (!user || !user.role) return false;
  return STAFF_ROLES.has(String(user.role).trim().toLowerCase());
}

export function setAuthSession(token, user) {
  try {
    if (token) localStorage.setItem('tdmu_token', token);
    if (user) {
      localStorage.setItem('tdmu_user', JSON.stringify(user));
      if (user.id !== undefined) localStorage.setItem('tdmu_user_id', String(user.id));
      if (user.ho_ten || user.name) localStorage.setItem('tdmu_user_name', user.ho_ten || user.name);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tdmu_auth_change'));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem('tdmu_token');
    localStorage.removeItem('tdmu_user');
    localStorage.removeItem('tdmu_user_id');
    localStorage.removeItem('tdmu_user_name');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('tdmu_auth_change'));
    }
  } catch {
    // ignore storage errors
  }
}

export function installAuthFetchInterceptor() {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  if (window.__tdmuAuthFetchInstalled) return;
  window.__tdmuAuthFetchInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const urlStr = typeof input === 'string'
      ? input
      : (input && typeof input.url === 'string' ? input.url : '');

    const isSameOriginApi =
      urlStr.startsWith('/api/') ||
      urlStr === '/api' ||
      urlStr.startsWith(`${window.location.origin}/api/`);

    if (!isSameOriginApi) {
      return originalFetch(input, init);
    }

    const token = getStoredToken();
    const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await originalFetch(input, { ...init, headers });

    if (response.status === 401 && token && !urlStr.includes('/api/auth/login')) {
      const path = window.location.pathname || '';
      if (path.startsWith('/admin')) {
        clearAuthSession();
        window.location.replace(`/dang-nhap?redirect=${encodeURIComponent(path + window.location.search)}`);
      }
    }

    return response;
  };
}
