import {
  NOTICE_WINDOW_MS,
  clearSessionNotice,
  rememberSessionReplaced,
  replacedDeviceFromError,
  takeSessionNotice,
} from '../auth/session-notice';

const refreshError = (status: number, data: Record<string, unknown>) => ({ response: { status, data } });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36';

describe('Lời giải thích khi bị đăng nhập ở máy khác', () => {
  beforeEach(() => sessionStorage.clear());

  it('chỉ nhận lỗi 401 có code SESSION_REPLACED; loại thiết bị theo trình duyệt đang mở', () => {
    expect(replacedDeviceFromError(refreshError(401, { code: 'SESSION_REPLACED' }), IPHONE)).toBe('mobile');
    expect(replacedDeviceFromError(refreshError(401, { code: 'SESSION_REPLACED' }), WINDOWS)).toBe('desktop');
    // Hết hạn / đã đăng xuất / lỗi mạng: không phải bị thay phiên → không giải thích sai.
    expect(replacedDeviceFromError(refreshError(401, { message: 'Refresh Token không hợp lệ' }), WINDOWS)).toBeNull();
    expect(replacedDeviceFromError(refreshError(500, { code: 'SESSION_REPLACED' }), WINDOWS)).toBeNull();
    expect(replacedDeviceFromError(new Error('Network Error'), WINDOWS)).toBeNull();
  });

  it('đọc nhiều lần liền nhau vẫn còn (StrictMode chạy effect 2 lần, /login tải 2 lần) — đúng loại thiết bị', () => {
    rememberSessionReplaced('desktop');
    const t0 = 1_000_000;
    expect(takeSessionNotice(t0)).toMatch(/đăng nhập trên một máy tính khác/);
    expect(takeSessionNotice(t0 + 5)).toMatch(/máy tính khác/);
    expect(takeSessionNotice(t0 + 3_000)).toMatch(/máy tính khác/);
  });

  it('tải lại trang sau khi đã hiện quá thời hạn → không hiện nữa', () => {
    rememberSessionReplaced('mobile');
    const t0 = 2_000_000;
    expect(takeSessionNotice(t0)).toMatch(/điện thoại khác/);
    expect(takeSessionNotice(t0 + NOTICE_WINDOW_MS + 1)).toBeNull();
    expect(takeSessionNotice(t0 + NOTICE_WINDOW_MS + 2)).toBeNull();
  });

  it('đăng nhập lại thành công thì bỏ lời giải thích; đăng xuất bình thường không có gì để báo', () => {
    rememberSessionReplaced('desktop');
    clearSessionNotice();
    expect(takeSessionNotice()).toBeNull();
  });
});
