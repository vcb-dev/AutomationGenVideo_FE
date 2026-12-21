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

export interface ProviderUnitPricing {
    vnd_per_1k_chars?: number;
    vnd_per_clone?: number;
}

export type PricingByProvider = Record<string, ProviderUnitPricing | undefined>;

function isMissingUnitPrice(row: UsageByProvider, pricing?: ProviderUnitPricing): boolean {
    if (!pricing || Math.round(row.cost_vnd) > 0) return false;
    const missingTts = row.tts_count > 0 && !(Number(pricing.vnd_per_1k_chars) > 0);
    const missingClone = row.clone_count > 0 && !(Number(pricing.vnd_per_clone) > 0);
    return missingTts || missingClone;
}

/**
 * Dòng phụ dưới ô "Đã tiêu hết": dùng nhiều nền tảng (hoặc chỉ Cartesia) → tách tiền từng nền tảng;
 * chỉ MiniMax (như trước khi có Cartesia) → null, giữ dòng đơn giá cũ.
 * Nền tảng có lượt dùng nhưng BE chưa đặt đơn giá → ghi "(chưa đặt giá)" thay vì "0đ" dễ hiểu nhầm miễn phí.
 */
export function providerCostBreakdown(
    byProvider: UsageByProvider[] | undefined | null,
    pricingByProvider?: PricingByProvider | null,
): string | null {
    const rows = (byProvider ?? []).filter((p) => p && (p.tts_count > 0 || p.clone_count > 0));
    if (rows.length === 0 || (rows.length === 1 && rows[0].provider === 'minimax')) return null;
    return rows
        .map((p) => isMissingUnitPrice(p, pricingByProvider?.[p.provider])
            ? `${p.label} (chưa đặt giá)`
            : `${p.label} ${Math.round(p.cost_vnd).toLocaleString('vi-VN')}đ`)
        .join(' · ');
}
