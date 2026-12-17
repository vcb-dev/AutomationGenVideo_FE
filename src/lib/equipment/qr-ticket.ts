import axios, { AxiosInstance } from 'axios';
import { apiClient } from '../api-client';
import { Asset, AvailabilityResponse, CreateBorrowRequestPayload, MemsLimits } from './api';
import type { BorrowFormApi } from './borrow-form-context';
import { compressImage } from './image-compressor';

export interface QrCode {
  code: string;
  expiresAt: string;
}

export interface QrTicketSession {
  ticket: string;
  expiresAt: string;
  user: { fullName: string | null; email: string; team: string | null };
}

export const QR_TICKET_TIMEOUT_MS = 45_000;
const STORAGE_KEY = 'mems-qr-ticket';

/** Máy tính đang đăng nhập xin mã QR dùng một lần. */
export async function issueQrCode(): Promise<QrCode> {
  const { data } = await apiClient.post<QrCode>('/mems/qr-tickets');
  return data;
}

/** Client riêng cho điện thoại: có timeout 45s, không gửi cookie, không đẩy về trang đăng nhập. */
export function createTicketClient(ticket?: string): AxiosInstance {
  return axios.create({
    baseURL: apiClient.defaults.baseURL,
    withCredentials: false,
    timeout: QR_TICKET_TIMEOUT_MS,
    headers: ticket ? { Authorization: `Bearer ${ticket}` } : {},
  });
}

export interface QrCodeStatus {
  used: boolean;
  expired: boolean;
}

/** Máy tính hỏi mã vừa cấp đã bị điện thoại quét chưa. */
export async function fetchQrCodeStatus(code: string): Promise<QrCodeStatus> {
  const { data } = await apiClient.post<QrCodeStatus>('/mems/qr-tickets/status', { code });
  return data;
}

export async function exchangeQrCode(code: string): Promise<QrTicketSession> {
  const { data } = await createTicketClient().post<QrTicketSession>('/mems/qr-tickets/exchange', { code });
  return data;
}

export function createTicketApi(ticket: string): BorrowFormApi {
  const client = createTicketClient(ticket);
  return {
    fetchAssets: async () => (await client.get<Asset[]>('/mems/qr/assets')).data,
    checkAvailability: async (params) =>
      (await client.get<AvailabilityResponse>('/mems/qr/availability', { params })).data,
    uploadRequestPhoto: async (file: File) => {
      const compressed = await compressImage(file);
      const form = new FormData();
      form.append('photo', compressed);
      return (await client.post<{ id: string; url: string }>('/mems/qr/request-photos', form)).data;
    },
    createBorrowRequest: async (payload: CreateBorrowRequestPayload) =>
      (await client.post<{ id: string; request_code: string; status: string }>('/mems/qr/requests', payload)).data,
    fetchLimits: async () => (await client.get<MemsLimits>('/mems/qr/limits')).data,
  };
}

/** Số giây còn hiệu lực của phiên QR (làm tròn xuống, tối thiểu 0). */
export function getTicketRemainingSeconds(expiresAtIso: string, now: number = Date.now()): number {
  const expiresMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, Math.floor((expiresMs - now) / 1000));
}

/** Định dạng bộ đếm ngược phiên QR dạng MM:SS. */
export function formatTicketCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Nhận diện lỗi HTTP 401 khi vé QR hết hạn hoặc không hợp lệ. */
export function isQrUnauthorizedError(error: unknown): boolean {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return status === 401;
}

/** Vé chỉ sống trong tab hiện tại: tải lại trang không phải quét lại, đóng tab là hết. */
export function saveTicketSession(session: QrTicketSession): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Trình duyệt chặn bộ nhớ thì chỉ mất tiện ích tải lại trang.
  }
}

export function loadTicketSession(now: number = Date.now()): QrTicketSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as QrTicketSession;
    if (!session?.ticket || !(new Date(session.expiresAt).getTime() > now)) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}
