import { rememberSessionReplaced, replacedDeviceFromError, takeSessionNotice } from '../auth/session-notice';

const refreshError = (status: number, data: Record<string, unknown>) => ({ response: { status, data } });

describe('Lời giải thích khi bị đăng nhập ở máy khác', () => {
  beforeEach(() => sessionStorage.clear());

  it('chỉ nhận lỗi 401 có code SESSION_REPLACED; loại thiết bị theo trình duyệt đang mở', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36';
    expect(replacedDeviceFromError(refreshError(401, { code: 'SESSION_REPLACED' }), iphone)).toBe('mobile');
    expect(replacedDeviceFromError(refreshError(401, { code: 'SESSION_REPLACED' }), windows)).toBe('desktop');
    // Hết hạn / đã đăng xuất / lỗi mạng: không phải bị thay phiên → không giải thích sai.
    expect(replacedDeviceFromError(refreshError(401, { message: 'Refresh Token không hợp lệ' }))).toBeNull();
    expect(replacedDeviceFromError(refreshError(500, { code: 'SESSION_REPLACED' }))).toBeNull();
    expect(replacedDeviceFromError(new Error('Network Error'))).toBeNull();
  });

  it('trang đăng nhập đọc được lời giải thích đúng một lần', () => {
    rememberSessionReplaced('desktop');
    expect(takeSessionNotice()).toMatch(/đăng nhập trên một máy tính khác/);
    expect(takeSessionNotice()).toBeNull();
    rememberSessionReplaced('mobile');
    expect(takeSessionNotice()).toMatch(/điện thoại khác/);
  });

  it('không có gì để báo khi đăng xuất bình thường', () => {
    expect(takeSessionNotice()).toBeNull();
  });
});
