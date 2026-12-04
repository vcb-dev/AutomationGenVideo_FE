import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { createSessionRefresher, csrfHeader, shouldAttemptRefresh } from './auth/refresh-session';
import { rememberSessionReplaced, replacedDeviceFromError } from './auth/session-notice';

const _sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Extend config type to track 429 retry attempts
interface RetryConfig extends InternalAxiosRequestConfig {
  _retry429?: number;
  /** Đã thử làm mới phiên cho request này chưa — chặn thử đi thử lại vô hạn. */
  _retriedAfterRefresh?: boolean;
  /** Request chạy nền: lỗi không được làm phiền người dùng — không chờ thử lại 429, không đẩy về trang đăng nhập. */
  background?: boolean;
}

/** Cấu hình cho request chạy nền (xem RetryConfig.background). */
export const BACKGROUND_REQUEST = { background: true } as Record<string, unknown>;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
const MUTATING = new Set(['post', 'put', 'patch', 'delete']);

export const apiClient = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 180000, // Tăng lên 3 phút để tránh timeout khi đăng Instagram Reels
});

// In-flight GET request deduplication: prevents multiple identical simultaneous GET calls.
// Key = method + url + serialized params. Value = the shared Promise.
const _inFlight = new Map<string, Promise<any>>();

/**
 * Xin access token mới bằng cookie refresh 7 ngày (HttpOnly).
 *
 * Gọi bằng `axios` trần chứ KHÔNG qua `apiClient`: đi qua apiClient thì chính request này lại
 * rơi vào interceptor bên dưới, và một lần refresh hỏng sẽ tự gọi lại chính nó.
 *
 * Export ra ngoài để `auth-store.ts` và `fetchWithAuth` bên dưới dùng chung đúng MỘT luồng —
 * không được để mỗi nơi tự gọi `/auth/refresh` riêng (xem lý do ở `createSessionRefresher`).
 */
export const sessionRefresher = createSessionRefresher(async () => {
  let data: { access_token?: string } | undefined;
  try {
    ({ data } = await axios.post(
      `${API_URL}/auth/refresh`,
      null,
      { withCredentials: true, headers: csrfHeader(document.cookie) },
    ));
  } catch (err) {
    // Bị lần đăng nhập khác cùng loại thiết bị thay phiên: ghi lại để trang đăng nhập giải thích, và đưa
    // về trang đăng nhập NGAY — kể cả khi request hỏng là request chạy nền (không thì kẹt ở dashboard
    // trống: mọi số liệu 0, tên vẫn hiện như còn đăng nhập).
    const replaced = replacedDeviceFromError(err, navigator.userAgent);
    if (replaced) {
      rememberSessionReplaced(replaced);
      if (!window.location.pathname.startsWith('/login')) window.location.href = '/login';
    }
    throw err;
  }

  const token: string | null = data?.access_token ?? 'valid';
  return token;
});

/**
 * Trang đang mở — BE ghi chi phí TikHub/Gemini của lượt gọi vào đúng trang của menu Khám phá Video
 * (vd tách Kênh nội bộ với Khám phá kênh dù gọi cùng một API). Xem BE common/api-usage.
 */
export const CLIENT_PAGE_HEADER = 'X-Client-Page';

function clientPageHeader(): Record<string, string> {
  return typeof window === 'undefined' ? {} : { [CLIENT_PAGE_HEADER]: window.location.pathname };
}

// Double-submit CSRF: cookie vcbi_csrf (không HttpOnly) gửi lại qua x-csrf-token.
// CsrfGuard trên POST /auth/logout và /auth/refresh từ chối nếu thiếu header này.
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window === 'undefined' || !config.headers) return config;
    config.headers[CLIENT_PAGE_HEADER] = window.location.pathname;
    const method = (config.method || 'get').toLowerCase();
    if (!MUTATING.has(method)) return config;
    const headers = csrfHeader(document.cookie);
    for (const [key, value] of Object.entries(headers)) {
      config.headers[key] = value;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor - 429 auto-retry + 401 redirect
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;

    // 429 Too Many Requests: wait then retry (max 3 times)
    if (error.response?.status === 429 && config && !config.background) {
      config._retry429 = (config._retry429 ?? 0) + 1;
      if (config._retry429 <= 3) {
        const retryAfterSec = parseInt(
          (error.response.headers as Record<string, string>)['retry-after'] ?? '5',
          10,
        );
        await _sleep(Math.max(retryAfterSec * 1000, 2000));
        return apiClient(config);
      }
    }

    // 401: access token sống 15 phút, refresh token sống 7 ngày. Xin token mới qua cookie rồi gửi lại
    // chính request vừa hỏng — người dùng không thấy gì. Chỉ khi xin không được mới coi là phiên đã chết.
    if (
      typeof window !== 'undefined' &&
      config &&
      shouldAttemptRefresh(error.response?.status, config.url, !!config._retriedAfterRefresh)
    ) {
      config._retriedAfterRefresh = true;

      const refreshed = await sessionRefresher.refresh().catch(() => null);
      if (refreshed) {
        return apiClient(config);
      }
    }

    if (error.response?.status === 401) {
      if (typeof window !== 'undefined') {
        if (!config?.url?.includes('/auth/login') && !config?.background) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  },
);

/**
 * Deduplicated GET: if an identical GET is already in-flight, returns the same Promise
 * instead of firing a second request to the server.
 */
export function dedupedGet<T = any>(url: string, params?: Record<string, any>): Promise<T> {
  const key = `${url}::${params ? JSON.stringify(params) : ''}`;
  const existing = _inFlight.get(key);
  if (existing) return existing as Promise<T>;

  const req = apiClient.get<T>(url, { params }).then((r) => {
    _inFlight.delete(key);
    return r.data;
  }).catch((e) => {
    _inFlight.delete(key);
    throw e;
  });

  _inFlight.set(key, req);
  return req;
}

/**
 * `fetch()` tự động gửi cookie (`credentials: 'include'`) + tự làm mới phiên khi ăn 401.
 */
export async function fetchWithAuth(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toLowerCase();
  const csrf = typeof document !== 'undefined' && MUTATING.has(method)
    ? csrfHeader(document.cookie)
    : {};
  const fetchInit: RequestInit = {
    ...init,
    credentials: init.credentials || 'include',
    headers: { ...clientPageHeader(), ...csrf, ...(init.headers as Record<string, string> | undefined) },
  };

  const response = await fetch(input, fetchInit);

  if (!shouldAttemptRefresh(response.status, input, false)) return response;

  const refreshed = await sessionRefresher.refresh().catch(() => null);
  if (!refreshed) return response;

  return fetch(input, fetchInit);
}

export default apiClient;
