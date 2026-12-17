/**
 * Nội dung hộp xác nhận cho hai thao tác tốn tiền / không hoàn tác được ở trang
 * Clone Voice: thêm giọng mới (mỗi lần clone đều bị nền tảng giọng — MiniMax hoặc Cartesia —
 * tính phí) và xoá giọng (xoá luôn trên nền tảng đó, muốn dùng lại phải clone lại — lại mất phí).
 *
 * Tách khỏi component vì đây là phần dễ sai nhất và cũng dễ test nhất: nút bấm
 * gọi đúng thao tác nào, câu chữ có nêu đúng hậu quả không.
 */

import type { VoiceProvider } from './voice-selection';
import { VOICE_PROVIDER_LABELS, normalizeVoiceProvider } from './voice-provider';

export type VoiceAction =
    | { kind: 'add'; voiceName: string; fileName: string; sizeBytes: number; gender: 'male' | 'female' }
    /** provider: nền tảng của chính giọng bị xoá (giọng cũ thiếu provider = MiniMax) */
    | { kind: 'delete'; voiceName: string; voiceId: string; provider?: string | null };

export interface ConfirmContent {
    title: string;
    description: string;
    /** Dòng cảnh báo nền vàng/đỏ — luôn nói rõ khoản tiền hoặc việc không hoàn tác được */
    warning: string;
    confirmLabel: string;
    /** 'danger' → nút đỏ (xoá), 'normal' → nút gradient cyan (thêm) */
    tone: 'danger' | 'normal';
}

const GENDER_LABEL: Record<'male' | 'female', string> = {
    male: 'Nam (Male)',
    female: 'Nữ (Female)',
};

/** providerLabel: nền tảng giọng Admin đang chọn ('MiniMax' | 'Cartesia'). */
export function buildConfirmContent(action: VoiceAction, providerLabel = 'MiniMax'): ConfirmContent {
    if (action.kind === 'delete') {
        return {
            title: 'Xoá giọng đã clone?',
            description: `Giọng "${action.voiceName}" sẽ bị xoá khỏi thư mục và xoá luôn khỏi tài khoản ${providerLabel}.`,
            warning: 'Không hoàn tác được. Muốn dùng lại giọng này bạn phải clone lại từ đầu và bị tính phí thêm một lần.',
            confirmLabel: 'Xoá giọng',
            tone: 'danger',
        };
    }

    const mb = (action.sizeBytes / 1024 / 1024).toFixed(2);
    return {
        title: 'Clone giọng mới?',
        description: `Tạo giọng "${action.voiceName}" (${GENDER_LABEL[action.gender]}) từ file ${action.fileName} — ${mb} MB.`,
        warning: `Mỗi lần clone đều bị ${providerLabel} tính phí, kể cả khi bạn clone trùng giọng cũ. Kiểm tra lại tên và file mẫu trước khi xác nhận.`,
        confirmLabel: 'Clone giọng',
        tone: 'normal',
    };
}

/**
 * Nền tảng nêu trong hộp xác nhận: xoá → nền tảng của chính giọng đó (danh sách có thể vừa tải lại
 * theo nền tảng khác khi hộp đang mở); thêm → nền tảng đang dùng.
 */
export function confirmProviderLabel(action: VoiceAction, activeProvider: VoiceProvider): string {
    const provider = action.kind === 'delete' ? normalizeVoiceProvider(action.provider) : activeProvider;
    return VOICE_PROVIDER_LABELS[provider];
}
