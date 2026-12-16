/**
 * Chức năng: nền tảng clone giọng (MiniMax / Cartesia) Admin chọn cho mọi người dùng.
 */

import { isProviderMismatchError, normalizeVoiceProvider, VOICE_PROVIDER_LABELS, VOICE_PROVIDER_RECHARGE_URLS } from '../voice-provider';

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
