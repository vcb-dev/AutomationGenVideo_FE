/**
 * Chức năng: ô "Đã tiêu hết" ở trang Tổng quan AI tách tiền theo nền tảng giọng.
 */
import { providerCostBreakdown } from '../provider-cost';

const row = (provider: string, label: string, cost_vnd: number, tts_count = 1, clone_count = 0) =>
    ({ provider, label, characters: 0, tts_count, clone_count, cost_vnd });

describe('providerCostBreakdown', () => {
    it('chỉ MiniMax hoặc chưa có dữ liệu → giữ dòng đơn giá cũ', () => {
        expect(providerCostBreakdown(undefined)).toBeNull();
        expect(providerCostBreakdown([])).toBeNull();
        expect(providerCostBreakdown([row('minimax', 'MiniMax', 43200)])).toBeNull();
    });

    it('có Cartesia → tách tiền từng nền tảng', () => {
        expect(providerCostBreakdown([row('minimax', 'MiniMax', 43200), row('cartesia', 'Cartesia', 8000, 0, 1)]))
            .toBe('MiniMax 43.200đ · Cartesia 8.000đ');
        expect(providerCostBreakdown([row('cartesia', 'Cartesia', 8000)])).toBe('Cartesia 8.000đ');
    });

    it('bỏ nền tảng không có lượt nào', () => {
        expect(providerCostBreakdown([row('minimax', 'MiniMax', 0, 0, 0), row('cartesia', 'Cartesia', 500)])).toBe('Cartesia 500đ');
    });

    it('BE chưa đặt đơn giá Cartesia → hiện "(chưa đặt giá)" thay vì "0đ"', () => {
        const pricing = {
            minimax: { vnd_per_1k_chars: 2600, vnd_per_clone: 38000 },
            cartesia: { vnd_per_1k_chars: 0, vnd_per_clone: 0 },
        };
        expect(providerCostBreakdown([row('minimax', 'MiniMax', 43200), row('cartesia', 'Cartesia', 0, 2, 0)], pricing))
            .toBe('MiniMax 43.200đ · Cartesia (chưa đặt giá)');
        expect(providerCostBreakdown([row('cartesia', 'Cartesia', 0, 0, 1)], { cartesia: { vnd_per_1k_chars: 1000, vnd_per_clone: 0 } }))
            .toBe('Cartesia (chưa đặt giá)');
    });
});
