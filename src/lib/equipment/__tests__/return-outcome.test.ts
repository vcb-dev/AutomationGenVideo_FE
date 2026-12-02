import {
  buildReturnUnitNote,
  formatReturnCandidateLabel,
  handoverAccessorySummary,
  pickNextReturnCandidate,
  returnOutcome,
  ReturnItem,
} from '../return-outcome';

const NAMES = {
  'CAM-001': ['Pin', 'Sạc', 'Dây đeo'],
  'LEN-002': ['Nắp trước', 'Nắp sau'],
};

const item = (over: Partial<ReturnItem> & { code: string }): ReturnItem => ({
  selected: true,
  conditionBefore: 'GOOD',
  conditionAfter: 'GOOD',
  photoCount: 1,
  accessories: [true, true, true],
  ...over,
});

describe('returnOutcome', () => {
  it('máy nguyên vẹn, đủ phụ kiện thì về thẳng Sẵn sàng', () => {
    const result = returnOutcome([item({ code: 'CAM-001' })], NAMES);
    expect(result.units[0]).toMatchObject({
      code: 'CAM-001',
      nextStatus: 'AVAILABLE',
      opensIncident: false,
    });
  });

  it('tình trạng xấu hơn lúc giao thì đi Kiểm tra sau trả và mở sự cố', () => {
    // BR-42: cho về Sẵn sàng ngay là người mượn kế tiếp lãnh hậu quả.
    const result = returnOutcome(
      [item({ code: 'CAM-001', conditionBefore: 'GOOD', conditionAfter: 'BROKEN' })],
      NAMES,
    );
    expect(result.units[0]).toMatchObject({
      nextStatus: 'POST_RETURN_CHECK',
      opensIncident: true,
    });
  });

  it('Tốt → Đã qua sử dụng là hao mòn bình thường: về kệ, không sự cố', () => {
    const result = returnOutcome([item({ code: 'CAM-001', conditionBefore: 'GOOD', conditionAfter: 'USED' })], NAMES);
    expect(result.units[0]).toMatchObject({ nextStatus: 'AVAILABLE', opensIncident: false });
  });

  it('chốt mất máy: không cần ảnh, máy thành Mất, mở sự cố', () => {
    const result = returnOutcome([item({ code: 'CAM-001', photoCount: 0, lost: true })], NAMES);
    expect(result.unitsMissingPhoto).toEqual([]);
    expect(result.canConfirm).toBe(true);
    expect(result.units[0]).toMatchObject({ nextStatus: 'LOST', opensIncident: true });
  });

  it('máy đã bị báo mất mà mang về được thì đi Kiểm tra sau trả', () => {
    const result = returnOutcome([item({ code: 'CAM-001', assetStatus: 'LOST' })], NAMES);
    expect(result.units[0].nextStatus).toBe('POST_RETURN_CHECK');
  });

  it('phiếu quá hạn thì báo trước sẽ mở sự cố trả trễ', () => {
    const result = returnOutcome([item({ code: 'CAM-001', overdue: true })], NAMES);
    expect(result.units[0]).toMatchObject({ nextStatus: 'AVAILABLE', opensIncident: true });
  });

  it('tình trạng tốt lên không bị coi là sự cố', () => {
    // Máy vừa đi bảo trì về thì tình trạng khá hơn lúc giao, không có gì để quy trách nhiệm.
    const result = returnOutcome(
      [item({ code: 'CAM-001', conditionBefore: 'USED', conditionAfter: 'GOOD' })],
      NAMES,
    );
    expect(result.units[0]).toMatchObject({ nextStatus: 'AVAILABLE', opensIncident: false });
  });

  it('mất phụ kiện bắt buộc trong lúc mượn thì đi kiểm tra và mở sự cố, khớp BE', () => {
    const result = returnOutcome(
      [item({ code: 'CAM-001', accessories: [true, false, true] })],
      NAMES,
    );
    expect(result.units[0]).toMatchObject({
      nextStatus: 'POST_RETURN_CHECK',
      opensIncident: true,
      missingAccessories: ['Sạc'],
    });
  });

  it('accessory missing since handover does not open an incident', () => {
    const result = returnOutcome(
      [item({ code: 'CAM-001', accessories: [true, false, true], accessoryMissingAtHandover: [false, true, false] })],
      NAMES,
    );
    expect(result.units[0]).toMatchObject({ nextStatus: 'POST_RETURN_CHECK', opensIncident: false });
  });

  it('optional accessory missing keeps the unit available', () => {
    const result = returnOutcome(
      [item({ code: 'CAM-001', accessories: [true, true, false], accessoryRequired: [true, true, false] })],
      NAMES,
    );
    expect(result.units[0]).toMatchObject({
      nextStatus: 'AVAILABLE',
      opensIncident: false,
      missingAccessories: ['Dây đeo'],
    });
  });

  it('thiếu ảnh khi trả thì chưa xác nhận nhận lại được', () => {
    const result = returnOutcome([item({ code: 'CAM-001', photoCount: 0 })], NAMES);
    expect(result.canConfirm).toBe(false);
    expect(result.unitsMissingPhoto).toEqual(['CAM-001']);
  });

  it('trả đủ mọi máy thì phiếu đóng', () => {
    const result = returnOutcome(
      [item({ code: 'CAM-001' }), item({ code: 'LEN-002' })],
      NAMES,
    );
    expect(result.requestStatus).toBe('CLOSED');
    expect(result.selectedCount).toBe(2);
  });

  it('còn một máy chưa mang tới thì phiếu chỉ là trả một phần', () => {
    const result = returnOutcome(
      [item({ code: 'CAM-001' }), item({ code: 'LEN-002', selected: false })],
      NAMES,
    );
    expect(result.requestStatus).toBe('PARTIALLY_RETURNED');
    expect(result.units).toHaveLength(1);
  });

  it('chưa chọn máy nào thì chưa xác nhận được', () => {
    const result = returnOutcome([item({ code: 'CAM-001', selected: false })], NAMES);
    expect(result.canConfirm).toBe(false);
  });

  it('tình trạng lạ được coi là mức xấu nhất', () => {
    // Thà bắt kiểm tra thừa còn hơn cho một máy không rõ tình trạng về thẳng kệ.
    const result = returnOutcome(
      [item({ code: 'CAM-001', conditionAfter: 'CHƯA_RÕ' })],
      NAMES,
    );
    expect(result.units[0].nextStatus).toBe('POST_RETURN_CHECK');
  });
});

describe('handoverAccessorySummary', () => {
  it('says complete only when nothing was missing at handover', () => {
    expect(handoverAccessorySummary([false, false])).toBe('Đủ 2 món');
  });
  it('counts what was already missing at handover', () => {
    expect(handoverAccessorySummary([true, false, false])).toBe('Thiếu 1/3 món');
  });
  it('a model without accessories', () => {
    expect(handoverAccessorySummary([])).toBe('Không có phụ kiện');
  });
});

describe('buildReturnUnitNote, formatReturnCandidateLabel & pickNextReturnCandidate', () => {
  it('ghép gọn ghi chú nhận trả và Độ mới (%) khi người dùng có chỉnh', () => {
    expect(buildReturnUnitNote('  Trầy nhẹ nắp pin  ', 90, false)).toBe('Trầy nhẹ nắp pin');
    expect(buildReturnUnitNote('  Lỏng ngàm  ', 85, true)).toBe('Độ mới: 85% · Lỏng ngàm');
    expect(buildReturnUnitNote('   ', 92, true)).toBe('Độ mới: 92%');
    expect(buildReturnUnitNote('   ', 90, false)).toBeUndefined();
  });

  it('hiển thị nhãn chọn phiếu đầy đủ Mã phiếu · Người mượn · Dự án', () => {
    expect(
      formatReturnCandidateLabel({
        request_code: 'REQ-01',
        owner_name: 'Hoàng Nam',
        project: 'Quay MV',
      }),
    ).toBe('REQ-01 · Hoàng Nam · Quay MV');
  });

  it('tự chuyển sang phiếu đang mượn kế tiếp khi phiếu hiện tại vừa đóng (CLOSED)', () => {
    const list = [{ id: 'r1' }, { id: 'r2' }];
    expect(pickNextReturnCandidate(list, 'r1', false)?.id).toBe('r1');
    expect(pickNextReturnCandidate([{ id: 'r2' }], 'r1', true)?.id).toBe('r2');
    expect(pickNextReturnCandidate([], 'r1', true)).toBeNull();
  });

  it('phiếu vừa đóng thì nhảy sang phiếu liền sau nó, không về đầu danh sách', () => {
    const before = ['r1', 'r2', 'r3', 'r4'];
    expect(pickNextReturnCandidate([{ id: 'r1' }, { id: 'r2' }, { id: 'r4' }], 'r3', true, before)?.id).toBe('r4');
    expect(pickNextReturnCandidate([{ id: 'r1' }, { id: 'r2' }], 'r3', true, before)?.id).toBe('r2');
  });
});
