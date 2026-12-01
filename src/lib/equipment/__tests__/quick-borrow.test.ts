import { buildClonedRequestDraft, buildQuickShiftPresets } from '../quick-borrow';
import type { BorrowRequest } from '../request-api';

describe('buildQuickShiftPresets — Chip chọn nhanh ca quay 1 chạm', () => {
  it('trước 08:00 sáng: Ca sáng và Ca chiều lấy ngày hôm nay, chưa hiện "Từ giờ đến 18:00"', () => {
    const earlyMorning = new Date(2026, 11, 2, 7, 20, 0, 0); // 07:20 ngày 02/12/2026
    const presets = buildQuickShiftPresets(earlyMorning);

    expect(presets.map((p) => p.key)).toEqual(['morning', 'afternoon', 'all_day_tomorrow']);
    expect(presets[0]).toMatchObject({
      fromTime: '2026-12-02T08:30',
      toTime: '2026-12-02T12:00',
    });
    expect(presets[1]).toMatchObject({
      fromTime: '2026-12-02T13:30',
      toTime: '2026-12-02T18:00',
    });
    expect(presets[2]).toMatchObject({
      fromTime: '2026-12-03T08:30',
      toTime: '2026-12-03T18:00',
    });
  });

  it('trong giờ làm buổi sáng (09:07): Ca sáng đẩy sang ngày mai, Ca chiều vẫn hôm nay, có chip "Từ giờ đến 18:00" làm tròn lên 15 phút', () => {
    const midMorning = new Date(2026, 11, 2, 9, 7, 0, 0); // 09:07 -> làm tròn lên 09:15
    const presets = buildQuickShiftPresets(midMorning);

    expect(presets.map((p) => p.key)).toEqual([
      'morning',
      'afternoon',
      'now_to_evening',
      'all_day_tomorrow',
    ]);
    expect(presets[0]).toMatchObject({
      fromTime: '2026-12-03T08:30',
      toTime: '2026-12-03T12:00',
    });
    expect(presets[1]).toMatchObject({
      fromTime: '2026-12-02T13:30',
      toTime: '2026-12-02T18:00',
    });
    expect(presets[2]).toMatchObject({
      fromTime: '2026-12-02T09:15',
      toTime: '2026-12-02T18:00',
    });
  });

  it('buổi chiều (15:30 đúng mốc 15p) và buổi tối (19:30 ngoài khung 08:00–17:00)', () => {
    const exactQuarter = new Date(2026, 11, 2, 15, 30, 0, 0);
    const afternoonPresets = buildQuickShiftPresets(exactQuarter);
    const nowChip = afternoonPresets.find((p) => p.key === 'now_to_evening');
    expect(nowChip).toMatchObject({
      fromTime: '2026-12-02T15:30',
      toTime: '2026-12-02T18:00',
    });
    // Ca chiều đã qua 13:30 nên chuyển sang ngày mai
    expect(afternoonPresets.find((p) => p.key === 'afternoon')?.fromTime).toBe(
      '2026-12-03T13:30',
    );

    const evening = new Date(2026, 11, 2, 19, 30, 0, 0);
    const nightPresets = buildQuickShiftPresets(evening);
    expect(nightPresets.find((p) => p.key === 'now_to_evening')).toBeUndefined();
  });
});

describe('buildClonedRequestDraft — Sao chép phiếu mượn 1 chạm ("Mượn lại")', () => {
  const sourceRequest = {
    request_code: 'REQ-20261120-008',
    project: 'Podcast CEO Talk #12',
    place: 'Studio A',
    purpose: 'WORK',
    note: 'Cần 2 chân boom mic',
    lines: [
      {
        id: 'l1',
        model_id: 'mod-sony-a74',
        quantity: 2,
        status: 'RETURNED',
        note: 'Gắn sẵn plate tripod',
        model: { id: 'mod-sony-a74', name: 'Sony A7 IV', category: { id: 'c1', name: 'Camera' } },
      },
      {
        id: 'l2',
        model_id: 'mod-retired-lens',
        quantity: 1,
        status: 'RETURNED',
        model: { id: 'mod-retired-lens', name: 'Macro 90mm Cũ', category: { id: 'c2', name: 'Lens' } },
      },
    ],
  } as BorrowRequest;

  it('sao chép đủ thông tin chung và giữ nguyên tất cả dòng thiết bị còn khả dụng', () => {
    const draft = buildClonedRequestDraft(sourceRequest, [
      { id: 'mod-sony-a74' },
      { id: 'mod-retired-lens' },
    ]);

    expect(draft.project).toBe('Podcast CEO Talk #12');
    expect(draft.place).toBe('Studio A');
    expect(draft.purpose).toBe('WORK');
    expect(draft.note).toBe('Cần 2 chân boom mic');
    expect(draft.hasSkippedModels).toBe(false);
    expect(draft.lines).toEqual([
      { modelId: 'mod-sony-a74', quantity: 2, note: 'Gắn sẵn plate tripod' },
      { modelId: 'mod-retired-lens', quantity: 1, note: undefined },
    ]);
    expect(draft.notice).toContain('REQ-20261120-008');
  });

  it('lọc bỏ model đã ngừng dùng hoặc hết máy trong kho và thông báo rõ tên model bị lược bỏ', () => {
    const draft = buildClonedRequestDraft(sourceRequest, [{ id: 'mod-sony-a74' }]);

    expect(draft.hasSkippedModels).toBe(true);
    expect(draft.skippedModelNames).toEqual(['Macro 90mm Cũ']);
    expect(draft.lines).toEqual([
      { modelId: 'mod-sony-a74', quantity: 2, note: 'Gắn sẵn plate tripod' },
    ]);
    expect(draft.notice).toContain('Macro 90mm Cũ');
  });
});
