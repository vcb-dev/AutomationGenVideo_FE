import {
    cartesiaLanguageName,
    importBlockReason,
    importResultMessage,
    isImportable,
    sortAccountVoices,
    type CartesiaAccountVoice,
} from '../cartesia-import'

const v = (over: Partial<CartesiaAccountVoice>): CartesiaAccountVoice => ({
    voice_id: 'v', name: 'HuyK', language: 'vi', imported: false, name_taken: false, ...over,
})

describe('cartesiaLanguageName', () => {
    it.each([
        ['vi', 'Tiếng Việt'], ['ja', 'Tiếng Nhật'], ['zh', 'Tiếng Trung'], ['id', 'Tiếng Indonesia'],
        ['TH', 'Tiếng Thái'], ['xx', 'XX'], ['', null], [null, null], [undefined, null],
    ])('%p → %p', (code, name) => {
        expect(cartesiaLanguageName(code as any)).toBe(name)
    })
})

describe('chọn được / lý do không chọn được', () => {
    it('giọng mới chọn được', () => {
        expect(isImportable(v({}))).toBe(true)
        expect(importBlockReason(v({}))).toBeNull()
    })
    it('đã có trong app', () => {
        expect(isImportable(v({ imported: true }))).toBe(false)
        expect(importBlockReason(v({ imported: true, app_name: 'HuyK' }))).toBe('Đã có trong app')
        expect(importBlockReason(v({ imported: true, app_name: 'HuyK VN' }))).toBe('Đã có trong app (tên "HuyK VN")')
    })
    it('trùng tên giọng Cartesia trong app', () => {
        expect(isImportable(v({ name_taken: true }))).toBe(false)
        expect(importBlockReason(v({ name_taken: true }))).toContain('Trùng tên')
    })
})

describe('sortAccountVoices', () => {
    it('giọng nhập được lên đầu, rồi theo tên; không sửa mảng gốc', () => {
        const input = [
            v({ voice_id: '1', name: 'HuyK - Tiếng Việt', imported: true }),
            v({ voice_id: '2', name: 'HuyK - Tiếng Thái' }),
            v({ voice_id: '3', name: 'HuyK - Tiếng Anh' }),
            v({ voice_id: '4', name: 'A trùng', name_taken: true }),
        ]
        const out = sortAccountVoices(input)
        expect(out.map((x) => x.voice_id)).toEqual(['3', '2', '4', '1'])
        expect(input[0].voice_id).toBe('1')
    })
})

describe('importResultMessage', () => {
    it('nhập hết', () => {
        expect(importResultMessage({ imported: [{ voice_id: 'a', name: 'A' }, { voice_id: 'b', name: 'B' }], skipped: [] }))
            .toEqual({ ok: true, text: 'Đã nhập 2 giọng Cartesia vào app' })
    })
    it('nhập một phần: nêu giọng bị bỏ qua và lý do', () => {
        const m = importResultMessage({
            imported: [{ voice_id: 'a', name: 'A' }],
            skipped: [{ voice_id: 'b', name: 'B', reason: 'Đã có trong app' }, { voice_id: 'c', reason: 'Không có trong tài khoản Cartesia đang cấu hình' }],
        })
        expect(m.ok).toBe(true)
        expect(m.text).toBe('Đã nhập 1 giọng Cartesia vào app · bỏ qua 2: B: Đã có trong app; c: Không có trong tài khoản Cartesia đang cấu hình')
    })
    it('không nhập được giọng nào → báo lỗi kèm lý do', () => {
        const m = importResultMessage({ imported: [], skipped: [{ voice_id: 'b', name: 'B', reason: 'Đã có trong app' }] })
        expect(m).toEqual({ ok: false, text: 'Không nhập được giọng nào — B: Đã có trong app' })
    })
    it('kết quả rỗng / thiếu trường không vỡ', () => {
        expect(importResultMessage({} as any)).toEqual({ ok: false, text: 'Không nhập được giọng nào' })
    })
})
