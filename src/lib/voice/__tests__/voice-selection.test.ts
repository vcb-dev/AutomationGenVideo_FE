/**
 * Chức năng: chọn giọng nào đang được dùng ở trang Tiện ích → Clone Voice.
 *
 * Trang này từng có BA nơi tự trả lời câu hỏi "giọng nào dùng được": danh sách bên
 * phải lọc một kiểu, chỗ tự chọn giọng sau khi tải danh sách lọc kiểu khác, nút
 * "Tạo giọng nói" lại lọc kiểu khác nữa. Hai chỗ sau quên loại giọng hệ thống —
 * hậu quả: giọng hệ thống của Minimax được tự chọn ngầm và cho phép bấm tạo,
 * trong khi nó KHÔNG hề hiện trong danh sách, người dùng không thấy mình đang
 * chọn cái gì. Test này khoá lại một luật duy nhất cho cả ba nơi.
 */

import {
    findDuplicateClonedVoice,
    isUsableVoice,
    pickDefaultVoice,
    removeVoiceFromList,
    type Voice,
} from '../voice-selection';

const voice = (over: Partial<Voice> & { voice_id: string }): Voice => ({
    name: 'Giọng ' + over.voice_id,
    provider: 'minimax',
    is_cloned: true,
    is_system: false,
    ...over,
});

describe('isUsableVoice', () => {
    it('cho phép giọng clone của Minimax', () => {
        expect(isUsableVoice(voice({ voice_id: 'v1' }))).toBe(true);
    });

    it('coi giọng thiếu provider là Minimax — bản ghi cũ trong DB không ghi cột provider', () => {
        expect(isUsableVoice(voice({ voice_id: 'v1', provider: null }))).toBe(true);
        expect(isUsableVoice(voice({ voice_id: 'v2', provider: '' }))).toBe(true);
        expect(isUsableVoice({ voice_id: 'v3', name: 'Cũ', is_cloned: true, is_system: false })).toBe(true);
    });

    it('loại giọng hệ thống — không hiện trong danh sách thì cũng không được chọn ngầm', () => {
        expect(isUsableVoice(voice({ voice_id: 'huyk', is_system: true }))).toBe(false);
    });

    it('loại giọng của provider khác (HeyGen) — endpoint TTS ở đây chỉ nói chuyện với Minimax', () => {
        expect(isUsableVoice(voice({ voice_id: 'hg1', provider: 'heygen' }))).toBe(false);
    });

    it('loại giọng không phải clone', () => {
        expect(isUsableVoice(voice({ voice_id: 'v1', is_cloned: false }))).toBe(false);
        expect(isUsableVoice(undefined)).toBe(false);
    });
});

describe('pickDefaultVoice', () => {
    it('giữ nguyên giọng đang chọn khi giọng đó vẫn dùng được', () => {
        const list = [voice({ voice_id: 'a' }), voice({ voice_id: 'b' })];
        expect(pickDefaultVoice(list, 'b')).toBe('b');
    });

    it('nhảy sang giọng đầu tiên khi giọng đang chọn không còn trong danh sách', () => {
        const list = [voice({ voice_id: 'a' }), voice({ voice_id: 'c' })];
        expect(pickDefaultVoice(list, 'b')).toBe('a');
    });

    it('tự chọn giọng đầu tiên khi chưa chọn gì — trạng thái khởi tạo của trang', () => {
        expect(pickDefaultVoice([voice({ voice_id: 'a' })], '')).toBe('a');
    });

    it('KHÔNG giữ giọng hệ thống dù nó có trong danh sách trả về', () => {
        const list = [voice({ voice_id: 'huyk', is_system: true }), voice({ voice_id: 'a' })];
        expect(pickDefaultVoice(list, 'huyk')).toBe('a');
    });

    it('trả chuỗi rỗng khi không còn giọng nào dùng được — thà chặn còn hơn gửi voice_id đã chết sang MiniMax', () => {
        expect(pickDefaultVoice([], 'b')).toBe('');
        expect(pickDefaultVoice([voice({ voice_id: 'huyk', is_system: true })], 'b')).toBe('');
    });
});

describe('removeVoiceFromList', () => {
    it('chỉ bỏ đúng giọng có voice_id trùng, giữ nguyên thứ tự các giọng còn lại', () => {
        const list = [voice({ voice_id: 'a' }), voice({ voice_id: 'b' }), voice({ voice_id: 'c' })];
        expect(removeVoiceFromList(list, 'b').map((v) => v.voice_id)).toEqual(['a', 'c']);
    });
});

describe('isUsableVoice theo nền tảng Admin chọn', () => {
    it('đang dùng Cartesia thì chỉ nhận giọng Cartesia', () => {
        expect(isUsableVoice(voice({ voice_id: 'c1', provider: 'cartesia' }), 'cartesia')).toBe(true);
        expect(isUsableVoice(voice({ voice_id: 'm1', provider: 'minimax' }), 'cartesia')).toBe(false);
        // Bản ghi cũ không có provider = MiniMax → ẩn khi đang dùng Cartesia
        expect(isUsableVoice(voice({ voice_id: 'm2', provider: null }), 'cartesia')).toBe(false);
    });

    it('mặc định vẫn là MiniMax (giữ hành vi cũ)', () => {
        expect(isUsableVoice(voice({ voice_id: 'c1', provider: 'cartesia' }))).toBe(false);
        expect(isUsableVoice(voice({ voice_id: 'm1' }))).toBe(true);
    });

    it('giọng hệ thống Cartesia vẫn bị loại', () => {
        expect(isUsableVoice(voice({ voice_id: 'c1', provider: 'cartesia', is_system: true }), 'cartesia')).toBe(false);
    });

    it('pickDefaultVoice bỏ giọng MiniMax đang chọn khi Admin chuyển sang Cartesia', () => {
        const list = [voice({ voice_id: 'm1' }), voice({ voice_id: 'c1', provider: 'cartesia' })];
        expect(pickDefaultVoice(list, 'm1', 'cartesia')).toBe('c1');
        expect(pickDefaultVoice(list, 'c1', 'minimax')).toBe('m1');
    });
});

describe('findDuplicateClonedVoice — trùng tên chỉ xét trong nền tảng đang dùng', () => {
    const list = [
        voice({ voice_id: 'm1', name: 'HuyK TH', provider: undefined }),  // bản ghi cũ không có provider = MiniMax
        voice({ voice_id: 'm2', name: 'Anh Tú', provider: '' }),            // provider rỗng cũng là MiniMax
        voice({ voice_id: 'c1', name: 'Chị Lan', provider: 'cartesia' }),
    ];

    it('trùng tên với giọng MiniMax đang ẩn thì vẫn cho clone trên Cartesia', () => {
        expect(findDuplicateClonedVoice(list, 'HuyK TH', 'cartesia')).toBeUndefined();
    });

    it('trùng trong cùng nền tảng thì chặn (không phân biệt hoa thường, khoảng trắng)', () => {
        expect(findDuplicateClonedVoice(list, '  huyk th ', 'minimax')?.voice_id).toBe('m1');
        expect(findDuplicateClonedVoice(list, 'chị lan', 'cartesia')?.voice_id).toBe('c1');
        expect(findDuplicateClonedVoice(list, 'anh tú', 'minimax')?.voice_id).toBe('m2');
        expect(findDuplicateClonedVoice(list, 'anh tú', 'cartesia')).toBeUndefined();
    });

    it('giọng chưa clone hoặc tên rỗng không tính', () => {
        expect(findDuplicateClonedVoice([voice({ voice_id: 'x', name: 'A', is_cloned: false })], 'A')).toBeUndefined();
        expect(findDuplicateClonedVoice(list, '   ')).toBeUndefined();
    });
});
