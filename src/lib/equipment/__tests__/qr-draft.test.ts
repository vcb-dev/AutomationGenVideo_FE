import {
  QR_DRAFT_STORAGE_KEY,
  clearQrBorrowDraft,
  hasMeaningfulQrDraft,
  loadQrBorrowDraft,
  saveQrBorrowDraft,
} from '../qr-draft';

const OWNER = 'member@vcb.vn';

describe('qr-draft — Tự động lưu nháp phiếu mượn QR trên điện thoại', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('không lưu nháp rỗng mặc định để tránh hiện cảnh báo khôi phục giả', () => {
    const blank = {
      project: '   ',
      place: '',
      purpose: 'WORK' as const,
      fromTime: '',
      toTime: '',
      note: '',
      lines: [{ modelId: '', quantity: 1 }],
    };
    expect(hasMeaningfulQrDraft(blank)).toBe(false);
    saveQrBorrowDraft(blank, OWNER);
    expect(localStorage.getItem(`${QR_DRAFT_STORAGE_KEY}:${OWNER}`)).toBeNull();
    expect(loadQrBorrowDraft(OWNER)).toBeNull();
  });

  it('lưu và đọc lại đầy đủ thông tin dự án, khung giờ và các dòng thiết bị đã chọn', () => {
    saveQrBorrowDraft(
      {
        project: 'Quay TVC Tết 2027',
        place: 'Phim trường Quận 9',
        purpose: 'PERSONAL',
        fromTime: '2026-12-02T08:30',
        toTime: '2026-12-02T18:00',
        note: 'Cần thẻ nhớ tốc độ cao',
        lines: [
          { modelId: 'mod-fx3', quantity: 2, note: 'Kèm cage' },
          { modelId: 'mod-dji-mic', quantity: 1 },
        ],
      },
      OWNER,
      1700000000000,
    );

    const loaded = loadQrBorrowDraft(OWNER);
    expect(loaded).toEqual({
      project: 'Quay TVC Tết 2027',
      place: 'Phim trường Quận 9',
      purpose: 'PERSONAL',
      fromTime: '2026-12-02T08:30',
      toTime: '2026-12-02T18:00',
      note: 'Cần thẻ nhớ tốc độ cao',
      lines: [
        { modelId: 'mod-fx3', quantity: 2, note: 'Kèm cage' },
        { modelId: 'mod-dji-mic', quantity: 1 },
      ],
      savedAt: 1700000000000,
    });
  });

  it('xoá sạch nháp sau khi gửi phiếu thành công và chịu được JSON hỏng', () => {
    localStorage.setItem(`${QR_DRAFT_STORAGE_KEY}:${OWNER}`, '{invalid-json');
    expect(loadQrBorrowDraft(OWNER)).toBeNull();

    saveQrBorrowDraft({
      project: 'Quay nhanh',
      place: 'Studio 1',
      purpose: 'WORK',
      fromTime: '',
      toTime: '',
      note: '',
      lines: [{ modelId: 'm1', quantity: 1 }],
    }, OWNER);
    expect(loadQrBorrowDraft(OWNER)).not.toBeNull();

    clearQrBorrowDraft(OWNER);
    expect(loadQrBorrowDraft(OWNER)).toBeNull();
  });

  it('nháp sống qua tab mới (quét mã QR mới) và tách riêng theo người dùng', () => {
    saveQrBorrowDraft(
      { project: 'Quay sự kiện', place: 'Hội trường', purpose: 'WORK', fromTime: '', toTime: '', note: '', lines: [] },
      OWNER,
    );
    sessionStorage.clear();
    expect(loadQrBorrowDraft(OWNER.toUpperCase())?.project).toBe('Quay sự kiện');
    expect(loadQrBorrowDraft('nguoi-khac@vcb.vn')).toBeNull();
  });
});
