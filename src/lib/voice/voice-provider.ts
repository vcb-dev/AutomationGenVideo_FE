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

/**
 * Khoá đồng bộ chống bấm đúp hành động tính phí (vd performClone trong khoảng chờ getVoiceProvider()):
 * React state chưa kịp cập nhật trong cùng tick nên cần khoá tức thời trước lệnh await đầu tiên.
 */
export function createActionLock() {
    let locked = false;
    return {
        isLocked: () => locked,
        tryAcquire: () => {
            if (locked) return false;
            locked = true;
            return true;
        },
        release: () => {
            locked = false;
        },
    };
}

/**
 * Giữ vé của request mới nhất (vd fetchVoices gọi chồng khi Admin vừa đổi nền tảng):
 * response cũ về muộn không được ghi đè activeProvider / danh sách giọng mới.
 */
export function createLatestGuard() {
    let latest = 0;
    return {
        next: () => ++latest,
        isLatest: (ticket: number) => ticket === latest,
    };
}
