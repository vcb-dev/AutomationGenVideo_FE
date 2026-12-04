/**
 * Lý do phiên vừa kết thúc, để trang đăng nhập giải thích cho người dùng thay vì đá ra im lặng.
 *
 * Mỗi tài khoản có 1 phiên máy tính + 1 phiên điện thoại. Đăng nhập ở một máy cùng loại khác thì phiên ở
 * máy này bị thay: BE trả 401 kèm code SESSION_REPLACED ở /auth/refresh. Lưu sessionStorage (theo tab)
 * vì interceptor chuyển trang bằng window.location — state trong bộ nhớ không sống qua lần chuyển đó.
 */

const KEY = 'vcbi_session_notice';
export const SESSION_REPLACED = 'SESSION_REPLACED';
/**
 * Lời giải thích còn hiện trong bấy nhiêu ms kể từ lần đầu hiện. Không xoá ngay khi đọc: trên đường về
 * /login trang có thể được dựng nhiều lần (StrictMode chạy effect 2 lần, client nav rồi tải lại cả trang) —
 * bản trước đọc xong xoá luôn nên lần dựng cuối cùng (cái người dùng thấy) không còn gì.
 */
export const NOTICE_WINDOW_MS = 10_000;

export type SessionDevice = 'desktop' | 'mobile';

interface StoredNotice {
  device: SessionDevice;
  firstShownAt?: number;
}

/** Cùng luật với BE (session-device.ts): UA điện thoại/máy tính bảng = phiên điện thoại. */
export function deviceFromUserAgent(ua: string): SessionDevice {
  return /Mobi|Android|iPhone|iPad|iPod|Windows Phone|Opera Mini|IEMobile/i.test(ua) ? 'mobile' : 'desktop';
}

/**
 * Đọc lỗi của /auth/refresh: có phải bị phiên khác thay thế không, và ở loại thiết bị nào.
 * Phiên bị thay luôn cùng loại với thiết bị đang mở trang → lấy loại từ UA của chính trình duyệt.
 */
export function replacedDeviceFromError(err: unknown, userAgent = ''): SessionDevice | null {
  const res = (err as { response?: { status?: number; data?: { code?: string } } })?.response;
  if (res?.status !== 401 || res.data?.code !== SESSION_REPLACED) return null;
  return deviceFromUserAgent(userAgent);
}

export function rememberSessionReplaced(device: SessionDevice) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ device } satisfies StoredNotice));
  } catch {
    /* chế độ riêng tư chặn storage: bỏ qua, chỉ mất lời giải thích */
  }
}

/** Lời giải thích cho trang đăng nhập; null khi không có hoặc đã hiện quá NOTICE_WINDOW_MS. */
export function takeSessionNotice(now = Date.now()): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredNotice;
    if (stored.firstShownAt === undefined) {
      sessionStorage.setItem(KEY, JSON.stringify({ ...stored, firstShownAt: now }));
    } else if (now - stored.firstShownAt > NOTICE_WINDOW_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    const kind = stored.device === 'mobile' ? 'điện thoại' : 'máy tính';
    return `Bạn đã bị đăng xuất vì tài khoản vừa đăng nhập trên một ${kind} khác. Mỗi tài khoản dùng được 1 máy tính và 1 điện thoại cùng lúc. Nếu không phải bạn, hãy đổi mật khẩu.`;
  } catch {
    return null;
  }
}

/** Đăng nhập lại thành công: bỏ lời giải thích cũ. */
export function clearSessionNotice() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* bỏ qua */
  }
}

let redirecting = false;

/**
 * Chuyển về /login đúng MỘT lần: refresher và interceptor 401 cùng muốn chuyển — gán location 2 lần
 * làm /login tải 2 lần.
 */
export function redirectToLogin() {
  if (redirecting || window.location.pathname.startsWith('/login')) return;
  redirecting = true;
  window.location.href = '/login';
}

export function isRedirectingToLogin() {
  return redirecting;
}
