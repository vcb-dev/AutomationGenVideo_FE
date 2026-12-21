import { allLinesHaveEnough, duplicateRequestCode, LineAvailabilityState, rangeProblem } from '../submit-readiness';

const line = (over: Partial<LineAvailabilityState> = {}): LineAvailabilityState => ({
  modelId: 'm1',
  checking: false,
  availability: { enough: true },
  ...over,
});

describe('allLinesHaveEnough', () => {
  it('true when every chosen line has enough units', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: 'm2' })])).toBe(true);
  });

  it('false when one line is short', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: 'm2', availability: { enough: false } })])).toBe(false);
  });

  it('false while a line is still being checked', () => {
    expect(allLinesHaveEnough([line({ checking: true })])).toBe(false);
  });

  it('false when availability has not been fetched', () => {
    expect(allLinesHaveEnough([line({ availability: null })])).toBe(false);
  });

  it('ignores empty lines but needs at least one chosen line', () => {
    expect(allLinesHaveEnough([line(), line({ modelId: '', availability: null })])).toBe(true);
    expect(allLinesHaveEnough([line({ modelId: '', availability: null })])).toBe(false);
  });
});

describe('rangeProblem', () => {
  const NOW = new Date('2026-11-30T03:00:00Z');
  it('nothing to say until both times are picked', () => {
    expect(rangeProblem('', '2026-12-01T10:00', NOW)).toBeNull();
  });
  it('return before pickup', () => {
    expect(rangeProblem('2026-12-02T10:00', '2026-12-01T10:00', NOW)).toMatch(/sau thời điểm nhận/);
  });
  it('a range that already ended', () => {
    expect(rangeProblem('2026-10-01T08:00', '2026-10-02T08:00', NOW)).toMatch(/đã qua/);
  });
  it('a future range is fine', () => {
    expect(rangeProblem('2026-12-01T08:00', '2026-12-02T08:00', NOW)).toBeNull();
  });
});

describe('rangeProblem — trần ngày mượn từ BE', () => {
  const now = new Date('2099-01-01T00:00:00Z');
  it('vượt trần thì báo ngay trên form', () => {
    expect(rangeProblem('2099-01-02T08:00', '2099-01-05T08:00', now, 2)).toBe('Thời hạn mượn tối đa là 2 ngày cho mỗi phiếu.');
  });
  it('chưa tải được giới hạn thì không tự chặn', () => {
    expect(rangeProblem('2099-01-02T08:00', '2099-06-05T08:00', now)).toBeNull();
  });
});

describe('duplicateRequestCode', () => {
  it('lấy mã phiếu từ câu 409 trùng khoá', () => {
    expect(
      duplicateRequestCode('Phiếu REQ-20270111-005 đã được tạo từ lần gửi trước với nội dung khác. Nếu đây là yêu cầu khác…'),
    ).toBe('REQ-20270111-005');
  });

  it('409 hết máy không phải trùng khoá', () => {
    expect(duplicateRequestCode('Sony FX3 chỉ còn 1 máy trong khoảng này, phiếu xin 2.')).toBeNull();
  });
});
