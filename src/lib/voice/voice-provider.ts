import type { VoiceProvider } from './voice-selection';

export const VOICE_PROVIDER_LABELS: Record<VoiceProvider, string> = { minimax: 'MiniMax', cartesia: 'Cartesia' };

// Trang nạp tiền / gia hạn gói của từng nền tảng (mở tab mới, cần đăng nhập tài khoản công ty)
export const VOICE_PROVIDER_RECHARGE_URLS: Record<VoiceProvider, string> = {
    minimax: 'https://www.minimax.io/platform/user-center/payment/recharge',
    cartesia: 'https://play.cartesia.ai/subscription',
};

/**
 * Lỗi AI trả khi tạo voice bằng giọng của nền tảng Admin đã tắt (tab mở từ trước khi Admin đổi):
 * { error, code: 'provider_mismatch', active_provider } — trang cần tải lại danh sách giọng.
 */
export function isProviderMismatchError(body: unknown): boolean {
    return Boolean(body) && typeof body === 'object' && (body as { code?: unknown }).code === 'provider_mismatch';
}

/** Giá trị lạ hoặc thiếu → MiniMax (hành vi trước khi có Cartesia). */
export function normalizeVoiceProvider(value: unknown): VoiceProvider {
    return value === 'cartesia' ? 'cartesia' : 'minimax';
}

/**
 * Trước khi clone (tính phí ngay): nền tảng Admin đang chọn trên server khác nền tảng trang đang hiển thị
 * (Admin vừa đổi ở phiên khác) → câu báo để dừng lại; cùng nền tảng → null.
 */
export function providerSwitchedMessage(latestActive: unknown, shownProvider: VoiceProvider): string | null {
    if (latestActive === undefined || latestActive === null) return null;
    const latest = normalizeVoiceProvider(latestActive);
    if (latest === shownProvider) return null;
    const label = VOICE_PROVIDER_LABELS[latest];
    return `Admin vừa chuyển nền tảng giọng sang ${label}. Trang đã tải lại — kiểm tra lại rồi bấm clone (sẽ tính phí ${label}).`;
}

/** Ô "nội dung câu nói trong file mẫu" chỉ MiniMax dùng khi clone; Cartesia bỏ qua. */
export function providerUsesClonePromptText(provider: VoiceProvider): boolean {
    return provider === 'minimax';
}
