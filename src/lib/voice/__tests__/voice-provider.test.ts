/**
 * Chức năng: nền tảng clone giọng (MiniMax / Cartesia) Admin chọn cho mọi người dùng.
 */

import { normalizeVoiceProvider, VOICE_PROVIDER_LABELS, VOICE_PROVIDER_RECHARGE_URLS } from '../voice-provider';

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
