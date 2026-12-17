import {
  QR_TICKET_TIMEOUT_MS,
  QrTicketSession,
  createTicketClient,
  fetchQrCodeStatus,
  formatTicketCountdown,
  getTicketRemainingSeconds,
  isQrUnauthorizedError,
  loadTicketSession,
  saveTicketSession,
} from '../qr-ticket';
import { apiClient } from '../../api-client';

jest.mock('../../api-client', () => ({
  apiClient: { defaults: { baseURL: 'https://api.test/api' }, post: jest.fn() },
}));

const NOW = Date.UTC(2026, 10, 3, 9, 0, 0);
const SESSION: QrTicketSession = {
  ticket: 't1',
  expiresAt: new Date(NOW + 30 * 60_000).toISOString(),
  user: { fullName: 'Nguyễn A', email: 'a@vcb.vn', team: 'Media' },
};

describe('Vé tạo phiếu lưu trong tab', () => {
  beforeEach(() => sessionStorage.clear());

  it('lưu rồi đọc lại được khi còn hạn', () => {
    saveTicketSession(SESSION);
    expect(loadTicketSession(NOW)).toEqual(SESSION);
  });

  it('hết hạn thì bỏ khỏi bộ nhớ và trả null', () => {
    saveTicketSession(SESSION);
    expect(loadTicketSession(NOW + 30 * 60_000)).toBeNull();
    expect(sessionStorage.getItem('mems-qr-ticket')).toBeNull();
  });

  it('dữ liệu hỏng thì trả null', () => {
    sessionStorage.setItem('mems-qr-ticket', '{hỏng');
    expect(loadTicketSession(NOW)).toBeNull();
  });
});

describe('createTicketClient', () => {
  it('gắn vé vào Bearer, không gửi cookie, dùng chung base URL với apiClient và có timeout 45s', () => {
    const client = createTicketClient('t1');
    expect(client.defaults.headers.Authorization).toBe('Bearer t1');
    expect(client.defaults.withCredentials).toBe(false);
    expect(client.defaults.baseURL).toBe('https://api.test/api');
    expect(client.defaults.timeout).toBe(QR_TICKET_TIMEOUT_MS);
    expect(client.defaults.timeout).toBe(45_000);
  });

  it('chưa có vé thì không có header Authorization', () => {
    expect(createTicketClient().defaults.headers.Authorization).toBeUndefined();
  });

  it('tính bộ đếm ngược thời gian còn lại và nhận diện lỗi 401 hết hạn vé QR', () => {
    expect(getTicketRemainingSeconds(new Date(NOW + 95_400).toISOString(), NOW)).toBe(95);
    expect(formatTicketCountdown(95)).toBe('01:35');
    expect(getTicketRemainingSeconds(new Date(NOW - 5_000).toISOString(), NOW)).toBe(0);
    expect(formatTicketCountdown(0)).toBe('00:00');

    expect(isQrUnauthorizedError({ response: { status: 401 } })).toBe(true);
    expect(isQrUnauthorizedError({ response: { status: 500 } })).toBe(false);
    expect(isQrUnauthorizedError(new Error('Network Error'))).toBe(false);
  });
});

describe('fetchQrCodeStatus', () => {
  it('asks the BE with the session of the desktop that issued the code', async () => {
    (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { used: true, expired: false } });
    await expect(fetchQrCodeStatus('code-1')).resolves.toEqual({ used: true, expired: false });
    expect(apiClient.post).toHaveBeenCalledWith('/mems/qr-tickets/status', { code: 'code-1' });
  });
});
