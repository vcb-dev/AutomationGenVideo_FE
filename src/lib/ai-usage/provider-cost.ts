/**
 * Tiền giọng nói theo nền tảng (BE /ai/voice/usage/stats trả by_provider) — mỗi lượt đã được BE
 * tính theo đơn giá của nền tảng đọc/clone lượt đó (MiniMax hoặc Cartesia).
 */

export interface UsageByProvider {
    provider: string;
    label: string;
    characters: number;
    tts_count: number;
    clone_count: number;
    cost_vnd: number;
}

/**
 * Dòng phụ dưới ô "Đã tiêu hết": dùng nhiều nền tảng (hoặc chỉ Cartesia) → tách tiền từng nền tảng;
 * chỉ MiniMax (như trước khi có Cartesia) → null, giữ dòng đơn giá cũ.
 */
export function providerCostBreakdown(byProvider: UsageByProvider[] | undefined | null): string | null {
    const rows = (byProvider ?? []).filter((p) => p && (p.tts_count > 0 || p.clone_count > 0));
    if (rows.length === 0 || (rows.length === 1 && rows[0].provider === 'minimax')) return null;
    return rows.map((p) => `${p.label} ${Math.round(p.cost_vnd).toLocaleString('vi-VN')}đ`).join(' · ');
}
