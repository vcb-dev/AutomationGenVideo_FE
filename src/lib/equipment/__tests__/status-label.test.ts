import {
  statusLabel,
  conditionLabel,
  conditionOptionsFor,
  matchesStatusFilter,
  STATUS_GROUP_FILTER_OPTIONS,
  IN_STOCK_STATUS_FILTER,
  STATUS_OPTIONS,
  CONDITION_OPTIONS,
} from '../status-label';

describe('statusLabel', () => {
  it('dịch đủ tám trạng thái của BE', () => {
    expect(STATUS_OPTIONS).toHaveLength(8);
    expect(statusLabel('AVAILABLE')).toEqual({ label: 'Sẵn sàng', tone: 'ok' });
    expect(statusLabel('ON_LOAN')).toEqual({ label: 'Đang mượn', tone: 'busy' });
  });

  it('tách Bảo trì khỏi Hỏng bằng hai tông khác nhau', () => {
    // Gộp một tông từng khiến thủ kho tưởng máy đang bảo trì là máy đã hỏng.
    expect(statusLabel('UNDER_MAINTENANCE').tone).toBe('maint');
    expect(statusLabel('BROKEN').tone).toBe('bad');
  });

  it('POST_RETURN_CHECK có nhãn riêng, không rơi về mã thô', () => {
    // BR-42 bắt buộc trạng thái này; thiếu nó là màn kho hiện ra chuỗi in hoa khó đọc.
    expect(statusLabel('POST_RETURN_CHECK')).toEqual({
      label: 'Kiểm tra sau trả',
      tone: 'wait',
    });
  });

  it('enum lạ vẫn hiện mã thô thay vì ô trống', () => {
    expect(statusLabel('SOMETHING_NEW')).toEqual({ label: 'SOMETHING_NEW', tone: 'wait' });
  });
});

describe('conditionLabel', () => {
  it('dịch đủ bốn mức chọn được (Tốt, Đã qua sử dụng, Cần kiểm tra, Hỏng)', () => {
    expect(CONDITION_OPTIONS.map((o) => o.value)).toEqual(['GOOD', 'USED', 'NEEDS_CHECK', 'BROKEN']);
    expect(conditionLabel('GOOD').label).toBe('Tốt');
    expect(conditionLabel('USED').label).toBe('Đã qua sử dụng');
    expect(conditionLabel('NEEDS_CHECK').label).toBe('Cần kiểm tra');
    expect(conditionLabel('BROKEN').label).toBe('Hỏng');
  });

  it('tình trạng Cần kiểm tra không trùng nhãn với trạng thái Bảo trì', () => {
    expect(conditionLabel('NEEDS_CHECK').label).not.toBe(statusLabel('UNDER_MAINTENANCE').label);
  });

  it('BROKEN ở hai trục cho ra hai tông khác nhau', () => {
    expect(statusLabel('BROKEN').tone).toBe('bad');
    expect(conditionLabel('BROKEN').tone).toBe('broken');
  });
});

/**
 * Ô Tình trạng ở form sửa thiết bị.
 *
 * Ba mức chọn được không phủ hết enum của BE: màn Bàn giao luôn ghi `USED`, màn Kiểm tra ghi
 * được `IN_MAINTENANCE`. Đưa thẳng ba mức vào ô select thì máy vừa bàn giao xong mở form ra
 * không có option nào khớp — trình duyệt hiện ô trống hoặc nhảy về mục đầu, và người dùng đọc
 * sai tình trạng thật của chiếc máy đang cầm.
 */
describe('conditionOptionsFor', () => {
  it('giá trị đang có đứng đầu, không lặp lại ở dưới', () => {
    expect(conditionOptionsFor('NEEDS_CHECK').map((o) => o.value)).toEqual([
      'NEEDS_CHECK',
      'GOOD',
      'USED',
      'BROKEN',
    ]);
  });

  it('máy vừa bàn giao (USED) vẫn hiện đúng tình trạng của nó', () => {
    const options = conditionOptionsFor('USED');

    expect(options[0]).toEqual({ value: 'USED', label: 'Đã qua sử dụng' });
    expect(options.map((o) => o.value)).toContain('GOOD');
  });

  it('máy đang sửa (IN_MAINTENANCE) cũng vậy', () => {
    expect(conditionOptionsFor('IN_MAINTENANCE')[0]).toEqual({
      value: 'IN_MAINTENANCE',
      label: 'Bảo trì',
    });
  });

  it('vẫn chọn được cả ba mức chuẩn dù đang ở giá trị ngoài danh sách', () => {
    const values = conditionOptionsFor('USED').map((o) => o.value);

    expect(values).toEqual(expect.arrayContaining(['GOOD', 'NEEDS_CHECK', 'BROKEN']));
  });

  it('chưa có tình trạng thì chỉ hiện các mức chuẩn, không chèn ô rỗng', () => {
    expect(conditionOptionsFor('').map((o) => o.value)).toEqual([
      'GOOD',
      'USED',
      'NEEDS_CHECK',
      'BROKEN',
    ]);
  });

  it('mọi lựa chọn đều có nhãn tiếng Việt, không lòi enum thô', () => {
    for (const option of conditionOptionsFor('USED')) {
      expect(option.label).not.toMatch(/^[A-Z_]+$/);
    }
  });
});

describe('matchesStatusFilter & STATUS_GROUP_FILTER_OPTIONS', () => {
  it('hỗ trợ lọc nhóm trạng thái phân tách bằng dấu phẩy từ thẻ KPI /overview', () => {
    expect(STATUS_GROUP_FILTER_OPTIONS).toHaveLength(3);
    expect(matchesStatusFilter('UNDER_MAINTENANCE', 'UNDER_MAINTENANCE,BROKEN')).toBe(true);
    expect(matchesStatusFilter('BROKEN', 'UNDER_MAINTENANCE,BROKEN')).toBe(true);
    expect(matchesStatusFilter('AVAILABLE', 'UNDER_MAINTENANCE,BROKEN')).toBe(false);
    expect(matchesStatusFilter('POST_RETURN_CHECK', 'PENDING_INSPECTION,POST_RETURN_CHECK')).toBe(true);
    expect(matchesStatusFilter('AVAILABLE', '')).toBe(true);
  });

  it('thẻ Tổng thiết bị lọc ra đúng số máy còn trong kho, không gồm Mất/thanh lý', () => {
    expect(matchesStatusFilter('LOST', IN_STOCK_STATUS_FILTER)).toBe(false);
    expect(matchesStatusFilter('DISPOSED', IN_STOCK_STATUS_FILTER)).toBe(false);
    expect(matchesStatusFilter('ON_LOAN', IN_STOCK_STATUS_FILTER)).toBe(true);
  });
});
