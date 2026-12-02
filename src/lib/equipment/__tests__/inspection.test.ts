import {
  INSPECTION_CONDITION_OPTIONS,
  INSPECT_RESULT_OPTIONS,
  pendingReason,
  requiresNote,
  suggestedCondition,
  conclusionProblem,
  affectedRequestsNotice,
} from '../inspection';

/**
 * Chức năng: phần thuần của màn Kiểm tra — mắt xích duy nhất đưa máy trở lại Sẵn sàng.
 *
 * Vì sao đáng một file test riêng: một trong ba kết luận có TÁC DỤNG PHỤ (sinh lệnh bảo trì bỏ
 * ngỏ, giữ máy bận vô hạn về sau). Người kiểm tra phải đọc được điều đó trước khi bấm, và tình
 * trạng vật lý gợi ý phải nhất quán với kết luận — máy "Sẵn sàng" mà tình trạng "Hỏng" thì hai
 * cột trên cùng một dòng nói ngược nhau.
 */

describe('pendingReason', () => {
  it('phân biệt máy mới nhập với máy trả về', () => {
    // Hai lối vào bàn kiểm tra khác nhau về trách nhiệm: máy trả về có người vừa cầm đi.
    expect(pendingReason('PENDING_INSPECTION').tone).toBe('intake');
    expect(pendingReason('POST_RETURN_CHECK').tone).toBe('postReturn');
  });

  it('trạng thái lạ vẫn có nhãn, không để trống', () => {
    expect(pendingReason('TRANG_THAI_LA').label).toBeTruthy();
  });

  it('máy kho chuyển tay sang Chờ kiểm tra không bị ghi là "Mới nhập"', () => {
    const reason = pendingReason('PENDING_INSPECTION', null, {
      kind: 'CONDITION_CHANGED',
      detail: 'Đổi trạng thái: Sẵn sàng → Chờ kiểm tra · nghi lệch nét',
    });
    expect(reason.label).toBe('Chuyển tay sang Chờ kiểm tra');
    expect(reason.hint).toMatch(/nghi lệch nét/);
    expect(pendingReason('PENDING_INSPECTION', null, { kind: 'INTAKE' }).label).toBe('Mới nhập, chờ kiểm');
  });

  it('máy báo mất rồi mang về không bị ghi là "tệ đi/thiếu phụ kiện"', () => {
    const reason = pendingReason('POST_RETURN_CHECK', { note: 'Máy đã bị báo mất trước khi nhận lại', incidents: [] });
    expect(reason.label).toBe('Báo mất rồi mang về được');
    expect(reason.hint).not.toMatch(/tệ đi/);
    expect(pendingReason('POST_RETURN_CHECK', { incidents: [{ kind: 'LOST' }] }).label).toBe(
      'Báo mất rồi mang về được',
    );
  });
});

describe('INSPECT_RESULT_OPTIONS', () => {
  it('đúng ba kết luận mà BE nhận', () => {
    expect(INSPECT_RESULT_OPTIONS.map((o) => o.value)).toEqual(['AVAILABLE', 'UNDER_MAINTENANCE', 'BROKEN']);
  });

  it('mỗi kết luận đều nói rõ hệ quả', () => {
    for (const option of INSPECT_RESULT_OPTIONS) {
      expect(option.consequence.length).toBeGreaterThan(20);
    }
  });

  it('kết luận Bảo trì nói rõ nó sinh lệnh bảo trì', () => {
    // Tác dụng phụ duy nhất trong ba lựa chọn; giấu đi là thủ kho bấm mà không biết máy sẽ bận
    // vô hạn cho tới khi có người đóng lệnh.
    const maintenance = INSPECT_RESULT_OPTIONS.find((o) => o.value === 'UNDER_MAINTENANCE');
    expect(maintenance?.consequence).toMatch(/lệnh bảo trì/);
  });
});

describe('suggestedCondition', () => {
  it('cho về kệ mà đang mang tình trạng xấu thì để trống, bắt người kiểm tự chọn', () => {
    expect(suggestedCondition('AVAILABLE', 'BROKEN')).toBe('');
    expect(suggestedCondition('AVAILABLE', 'NEEDS_CHECK')).toBe('');
    expect(suggestedCondition('AVAILABLE', 'IN_MAINTENANCE')).toBe('');
  });

  it('cho về kệ mà tình trạng đã ổn thì giữ nguyên', () => {
    // Không tự hạ một chiếc đang Tốt xuống Đã dùng chỉ vì nó đi qua bàn kiểm tra.
    expect(suggestedCondition('AVAILABLE', 'GOOD')).toBe('GOOD');
    expect(suggestedCondition('AVAILABLE', 'USED')).toBe('USED');
  });

  it('bảo trì và hỏng thì tình trạng bám theo kết luận', () => {
    expect(suggestedCondition('UNDER_MAINTENANCE', 'GOOD')).toBe('IN_MAINTENANCE');
    expect(suggestedCondition('BROKEN', 'GOOD')).toBe('BROKEN');
  });
});

describe('requiresNote', () => {
  it('chỉ kết luận Bảo trì bắt buộc nêu lý do', () => {
    // Ghi chú đó thành nội dung của lệnh bảo trì; bỏ trống là sinh ra một lệnh không ai biết vì sao.
    expect(requiresNote('UNDER_MAINTENANCE')).toBe(true);
    expect(requiresNote('AVAILABLE')).toBe(false);
    expect(requiresNote('BROKEN')).toBe(false);
  });
});

describe('conclusionProblem', () => {
  it('no conclusion picked yet', () => {
    expect(conclusionProblem({ result: null, condition: 'BROKEN', note: '' })).toMatch(/Chọn kết luận/);
  });

  it('a broken unit cannot go back on the shelf', () => {
    expect(conclusionProblem({ result: 'AVAILABLE', condition: 'BROKEN', note: '' })).toMatch(
      /Tốt hoặc Đã qua sử dụng/,
    );
    expect(conclusionProblem({ result: 'AVAILABLE', condition: '', note: '' })).toMatch(/Chọn tình trạng/);
  });

  it('back on the shelf in good condition is fine', () => {
    expect(conclusionProblem({ result: 'AVAILABLE', condition: 'USED', note: '' })).toBeNull();
  });

  it('maintenance needs a reason', () => {
    expect(conclusionProblem({ result: 'UNDER_MAINTENANCE', condition: 'IN_MAINTENANCE', note: ' ' })).toMatch(/lý do/);
    expect(conclusionProblem({ result: 'BROKEN', condition: 'BROKEN', note: '' })).toBeNull();
  });
});

describe('affectedRequestsNotice', () => {
  it('names the requests the unit was removed from', () => {
    expect(affectedRequestsNotice({ unpinned_requests: ['REQ-1', 'REQ-2'], shortage_requests: [] })).toMatch(
      /gỡ khỏi phiếu REQ-1, REQ-2/,
    );
  });
  it('phiếu chỉ thiếu máy không bị gọi là "bị gỡ máy"', () => {
    const text = affectedRequestsNotice({ unpinned_requests: ['REQ-1'], shortage_requests: ['REQ-3'] });
    expect(text).toMatch(/gỡ khỏi phiếu REQ-1 —/);
    expect(text).toMatch(/Phiếu REQ-3 giờ thiếu máy/);
    expect(text).not.toMatch(/gỡ khỏi phiếu REQ-1, REQ-3/);
  });
  it('BE cũ chỉ trả affected_requests thì vẫn báo như bị gỡ', () => {
    expect(affectedRequestsNotice({ affected_requests: ['REQ-9'] })).toMatch(/gỡ khỏi phiếu REQ-9/);
  });
  it('says nothing when no request was affected', () => {
    expect(affectedRequestsNotice({ affected_requests: [] })).toBe('');
    expect(affectedRequestsNotice(undefined)).toBe('');
  });
});

describe('INSPECTION_CONDITION_OPTIONS', () => {
  it('hiển thị đủ 5 mức tình trạng tiếng Việt rõ nghĩa, không lộ mã enum tiếng Anh trong ngoặc', () => {
    expect(INSPECTION_CONDITION_OPTIONS.map((o) => o.label)).toEqual([
      'Tốt',
      'Đã qua sử dụng',
      'Cần kiểm tra',
      'Bảo trì',
      'Hỏng',
    ]);
    for (const opt of INSPECTION_CONDITION_OPTIONS) {
      expect(opt.label).not.toMatch(/\([A-Z_]+\)/);
    }
  });
});
