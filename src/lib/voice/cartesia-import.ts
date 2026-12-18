/**
 * Admin nhập giọng có sẵn trong tài khoản Cartesia (tạo thẳng trên trang Cartesia) vào app.
 * BE: GET /ai/voice/cartesia/voices, POST /ai/voice/cartesia/import — chỉ Admin.
 */

export interface CartesiaAccountVoice {
    voice_id: string;
    name: string;
    /** Mã ISO Cartesia (vi, ja, zh...) — rỗng nếu Cartesia không ghi */
    language: string;
    description?: string;
    created_at?: string | null;
    /** Đã có bản ghi trong app (nhập rồi hoặc clone qua app) */
    imported: boolean;
    /** Tên đang dùng trong app nếu đã có */
    app_name?: string | null;
    /** Chưa có trong app nhưng app đã có giọng Cartesia khác cùng tên → nhập sẽ bị bỏ qua */
    name_taken: boolean;
}

export interface CartesiaImportResult {
    success?: boolean;
    imported: { voice_id: string; name: string; language?: string; gender?: string }[];
    skipped: { voice_id: string; name?: string; reason: string }[];
}

const LANGUAGE_NAMES: Record<string, string> = {
    vi: 'Tiếng Việt', en: 'Tiếng Anh', ja: 'Tiếng Nhật', zh: 'Tiếng Trung', ko: 'Tiếng Hàn',
    es: 'Tiếng Tây Ban Nha', fr: 'Tiếng Pháp', de: 'Tiếng Đức', pt: 'Tiếng Bồ Đào Nha', th: 'Tiếng Thái',
    ms: 'Tiếng Mã Lai', id: 'Tiếng Indonesia', it: 'Tiếng Ý', ru: 'Tiếng Nga', hi: 'Tiếng Hindi',
    ar: 'Tiếng Ả Rập', nl: 'Tiếng Hà Lan', pl: 'Tiếng Ba Lan', tr: 'Tiếng Thổ Nhĩ Kỳ', sv: 'Tiếng Thuỵ Điển',
};

/** Mã ngôn ngữ Cartesia → tên tiếng Việt; mã lạ thì hiện nguyên mã, rỗng thì null. */
export function cartesiaLanguageName(code: string | null | undefined): string | null {
    const c = (code ?? '').trim().toLowerCase();
    if (!c) return null;
    return LANGUAGE_NAMES[c] ?? c.toUpperCase();
}

export function isImportable(v: CartesiaAccountVoice): boolean {
    return !v.imported && !v.name_taken;
}

/** Vì sao không chọn được giọng này (null = chọn được). */
export function importBlockReason(v: CartesiaAccountVoice): string | null {
    if (v.imported) return v.app_name && v.app_name !== v.name ? `Đã có trong app (tên "${v.app_name}")` : 'Đã có trong app';
    if (v.name_taken) return 'Trùng tên với giọng Cartesia đã có trong app';
    return null;
}

/** Giọng nhập được lên đầu, sau đó theo tên (thứ tự tiếng Việt). */
export function sortAccountVoices(voices: CartesiaAccountVoice[]): CartesiaAccountVoice[] {
    return [...voices].sort((a, b) => {
        const d = Number(isImportable(b)) - Number(isImportable(a));
        return d !== 0 ? d : a.name.localeCompare(b.name, 'vi');
    });
}

/** Câu thông báo sau khi nhập: ok = có ít nhất một giọng được nhập. */
export function importResultMessage(result: CartesiaImportResult): { ok: boolean; text: string } {
    const imported = result.imported ?? [];
    const skipped = result.skipped ?? [];
    const skippedText = skipped
        .map((s) => `${s.name || s.voice_id}: ${s.reason}`)
        .join('; ');
    if (imported.length === 0) {
        return { ok: false, text: skipped.length ? `Không nhập được giọng nào — ${skippedText}` : 'Không nhập được giọng nào' };
    }
    const head = `Đã nhập ${imported.length} giọng Cartesia vào app`;
    return { ok: true, text: skipped.length ? `${head} · bỏ qua ${skipped.length}: ${skippedText}` : head };
}
