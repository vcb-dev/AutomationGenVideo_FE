/**
 * Lý do phiên vừa kết thúc, để trang đăng nhập giải thích cho người dùng thay vì đá ra im lặng.
 *
 * Mỗi tài khoản có 1 phiên máy tính + 1 phiên điện thoại. Đăng nhập ở một máy cùng loại khác thì phiên ở
 * máy này bị thay: BE trả 401 kèm code SESSION_REPLACED ở /auth/refresh. Lưu sessionStorage (theo tab)
 * vì interceptor chuyển trang bằng window.location — state trong bộ nhớ không sống qua lần chuyển đó.
 */

const KEY = 'vcbi_session_notice';
export const SESSION_REPLACED = 'SESSION_REPLACED';

export type SessionDevice = 'desktop' | 'mobile';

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
    sessionStorage.setItem(KEY, device);
  } catch {
    /* chế độ riêng tư chặn storage: bỏ qua, chỉ mất lời giải thích */
  }
}

/** Lấy rồi xoá — lời giải thích chỉ hiện một lần. */
export function takeSessionNotice(): string | null {
  try {
    const device = sessionStorage.getItem(KEY);
    if (!device) return null;
    sessionStorage.removeItem(KEY);
    const kind = device === 'mobile' ? 'điện thoại' : 'máy tính';
    return `Bạn đã bị đăng xuất vì tài khoản vừa đăng nhập trên một ${kind} khác. Mỗi tài khoản dùng được 1 máy tính và 1 điện thoại cùng lúc. Nếu không phải bạn, hãy đổi mật khẩu.`;
  } catch {
    return null;
  }
}
