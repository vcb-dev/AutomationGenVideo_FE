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
});
