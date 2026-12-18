/**
 * Chức năng: nền tảng clone giọng (MiniMax / Cartesia) Admin chọn cho mọi người dùng.
 */

import {
    createActionLock, createLatestGuard, isProviderMismatchError, normalizeVoiceProvider,
    providerSwitchedMessage, providerUsesClonePromptText, VOICE_PROVIDER_LABELS, VOICE_PROVIDER_RECHARGE_URLS,
} from '../voice-provider';

describe('voice-provider', () => {
    it('chỉ nhận cartesia, còn lại về minimax', () => {
        expect(normalizeVoiceProvider('cartesia')).toBe('cartesia');
        expect(normalizeVoiceProvider('minimax')).toBe('minimax');
        expect(normalizeVoiceProvider('heygen')).toBe('minimax');
        expect(normalizeVoiceProvider(undefined)).toBe('minimax');
    });

    it('mỗi nền tảng có nhãn và link nạp tiền', () => {
        expect(VOICE_PROVIDER_LABELS).toEqual({ minimax: 'MiniMax', cartesia: 'Cartesia' });
        expect(VOICE_PROVIDER_RECHARGE_URLS.minimax).toMatch(/^https:\/\/www\.minimax\.io\//);
        expect(VOICE_PROVIDER_RECHARGE_URLS.cartesia).toMatch(/^https:\/\/play\.cartesia\.ai\//);
    });
});

describe('isProviderMismatchError', () => {
    it('nhận đúng lỗi Admin đã đổi nền tảng', () => {
        expect(isProviderMismatchError({ error: '...', code: 'provider_mismatch', active_provider: 'cartesia' })).toBe(true);
        expect(isProviderMismatchError({ error: 'hết credit' })).toBe(false);
        expect(isProviderMismatchError(null)).toBe(false);
        expect(isProviderMismatchError('provider_mismatch')).toBe(false);
    });
});

describe('providerSwitchedMessage — chặn clone khi Admin vừa đổi nền tảng ở phiên khác', () => {
    it('server đã sang Cartesia mà trang còn hiện MiniMax → câu báo nêu nền tảng mới và phí', () => {
        const msg = providerSwitchedMessage('cartesia', 'minimax');
        expect(msg).toContain('Cartesia');
        expect(msg).toContain('tính phí Cartesia');
    });

    it('cùng nền tảng, hoặc không đọc được trạng thái → không chặn', () => {
        expect(providerSwitchedMessage('cartesia', 'cartesia')).toBeNull();
        expect(providerSwitchedMessage(undefined, 'minimax')).toBeNull();
        expect(providerSwitchedMessage(null, 'cartesia')).toBeNull();
    });

    it('giá trị lạ coi là MiniMax', () => {
        expect(providerSwitchedMessage('heygen', 'minimax')).toBeNull();
        expect(providerSwitchedMessage('heygen', 'cartesia')).toContain('MiniMax');
    });
});

describe('providerUsesClonePromptText', () => {
    it('chỉ MiniMax dùng lời thoại mẫu khi clone', () => {
        expect(providerUsesClonePromptText('minimax')).toBe(true);
        expect(providerUsesClonePromptText('cartesia')).toBe(false);
    });
});

describe('createActionLock — chặn bấm đúp clone trong lúc chờ kiểm nền tảng', () => {
    it('chỉ cho một lượt chạy song song, nhả khoá xong mới nhận lượt tiếp', () => {
        const lock = createActionLock();
        expect(lock.tryAcquire()).toBe(true);
        expect(lock.isLocked()).toBe(true);
        expect(lock.tryAcquire()).toBe(false);
        lock.release();
        expect(lock.isLocked()).toBe(false);
        expect(lock.tryAcquire()).toBe(true);
    });
});

describe('createLatestGuard — bỏ kết quả fetchVoices cũ về muộn', () => {
    it('chỉ chấp nhận vé của lần gọi sau cùng', () => {
        const guard = createLatestGuard();
        const first = guard.next();
        const second = guard.next();
        expect(guard.isLatest(first)).toBe(false);
        expect(guard.isLatest(second)).toBe(true);
    });
});
