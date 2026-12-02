import {
  DEFAULT_BORROW_LOG_VIEW,
  REQUEST_STATUS_FILTER_OPTIONS,
  canCancelRequest,
  canDeleteRequest,
  requestStatusBadge,
  returnLinkProblem,
} from '../request-status';

/**
 * Bảng dịch trạng thái phiếu mượn phải khớp TỪNG GIÁ TRỊ với enum `MemsRequestStatus` bên BE.
 *
 * Vì sao đáng một file test riêng: bản cũ tra bảng kèm `?? CANCELLED`, nên thiếu một khoá không
 * cho ra ô trống mà cho ra NHÃN SAI. Phiếu đang mượn hiện "Đã huỷ" — sai kiểu đó không ai nhìn
 * ra khi soát mắt, vì màn hình vẫn trông bình thường.
 */

/** Chép tay từ `enum MemsRequestStatus` trong schema.prisma. Lệch là test này phải đỏ. */
const ENUM_CUA_BE = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'PREPARING',
  'ON_LOAN',
  'PARTIALLY_RETURNED',
  'CLOSED',
];

describe('requestStatusBadge', () => {
  it.each(ENUM_CUA_BE)('có nhãn riêng cho %s', (status) => {
    expect(requestStatusBadge(status).label).not.toBe(status);
  });

  it('bốn trạng thái từng bị thiếu không còn hiện thành "Đã huỷ"', () => {
    // Đây là lỗi thật đã gặp: phiếu đang chuẩn bị, đang mượn, trả một phần và đã đóng đều rơi
    // vào nhãn dự phòng, trong khi thẻ thống kê ngay phía trên lại đếm đúng.
    for (const status of ['PREPARING', 'ON_LOAN', 'PARTIALLY_RETURNED', 'CLOSED']) {
      expect(requestStatusBadge(status).label).not.toBe('Đã huỷ');
    }
  });

  it('phân biệt được đã huỷ với đã hoàn trả', () => {
    expect(requestStatusBadge('CANCELLED').label).toBe('Đã huỷ');
    expect(requestStatusBadge('CLOSED').label).toBe('Đã hoàn trả');
  });

  it('giá trị lạ hiện mã thô, không mượn nhãn của trạng thái khác', () => {
    // Thà xấu mà trung thực: một nhãn dự phòng nghe hợp lý sẽ nói sai về phiếu mà không ai biết.
    expect(requestStatusBadge('TRANG_THAI_LA').label).toBe('TRANG_THAI_LA');
  });
});

describe('REQUEST_STATUS_FILTER_OPTIONS', () => {
  it('mọi lựa chọn lọc đều là trạng thái BE nhận', () => {
    // Ba lựa chọn cũ (`ASSIGNED`, `HANDED_OVER`, `COMPLETED`) không có trong enum: bấm vào là
    // BE trả lỗi chứ không lọc được gì.
    for (const option of REQUEST_STATUS_FILTER_OPTIONS) {
      if (option.value === '') continue;
      expect(ENUM_CUA_BE).toContain(option.value);
    }
  });
});

/**
 * Nút Huỷ phiếu phải hiện đúng bằng luật của BE.
 *
 * Hiện thừa thì người dùng bấm vào ăn 403; hiện thiếu thì phiếu đặt nhầm ngày nằm đó giữ chỗ
 * cho tới khi có người từ chối hộ.
 */
describe('canCancelRequest', () => {
  const cua_toi = { status: 'PENDING_APPROVAL', owner_id: 'toi' };
  const toi = { id: 'toi', isCatalogManager: false };
  const thu_kho = { id: 'thu-kho', isCatalogManager: true };

  it('chủ phiếu huỷ được phiếu của mình khi còn chờ duyệt', () => {
    expect(canCancelRequest(cua_toi, toi)).toBe(true);
  });

  it('chủ phiếu KHÔNG huỷ được sau khi phiếu đã duyệt', () => {
    // Kho đã bắt đầu soạn hàng; rút lui phải qua người giữ kho.
    expect(canCancelRequest({ ...cua_toi, status: 'APPROVED' }, toi)).toBe(false);
    expect(canCancelRequest({ ...cua_toi, status: 'PREPARING' }, toi)).toBe(false);
  });

  it('không phải phiếu của mình thì không hiện nút', () => {
    expect(canCancelRequest({ ...cua_toi, owner_id: 'nguoi-khac' }, toi)).toBe(false);
  });

  it('quản lý kho huỷ được mọi phiếu chưa bàn giao', () => {
    for (const status of ['PENDING_APPROVAL', 'APPROVED', 'PREPARING']) {
      expect(canCancelRequest({ status, owner_id: 'nguoi-khac' }, thu_kho)).toBe(true);
    }
  });

  it('máy đã ra khỏi kho thì không ai huỷ được', () => {
    // Đường về duy nhất là màn Nhận trả.
    for (const status of ['ON_LOAN', 'PARTIALLY_RETURNED', 'CLOSED', 'REJECTED', 'CANCELLED']) {
      expect(canCancelRequest({ status, owner_id: 'toi' }, thu_kho)).toBe(false);
      expect(canCancelRequest({ status, owner_id: 'toi' }, toi)).toBe(false);
    }
  });
});

/**
 * Nút Xoá phiếu trên Nhật ký mượn — phải khớp `DELETABLE_STATUSES` và quyền bên BE.
 * Hiện thừa thì bấm vào ăn 403/409; xoá được phiếu đang mượn là mất dấu máy ở ngoài.
 */
describe('canDeleteRequest', () => {
  const thu_kho = { isCatalogManager: true };
  const thanh_vien = { isCatalogManager: false };

  it.each(['DRAFT', 'REJECTED', 'CANCELLED', 'CLOSED'])(
    'quản lý kho xoá được phiếu đã khép lại: %s',
    (status) => {
      expect(canDeleteRequest({ status }, thu_kho)).toBe(true);
    },
  );

  it.each(['PENDING_APPROVAL', 'APPROVED', 'PREPARING', 'ON_LOAN', 'PARTIALLY_RETURNED'])(
    'phiếu còn chạy (%s) thì không hiện nút xoá',
    (status) => {
      expect(canDeleteRequest({ status }, thu_kho)).toBe(false);
    },
  );

  it('thành viên thường không bao giờ thấy nút xoá', () => {
    for (const status of ['DRAFT', 'REJECTED', 'CANCELLED', 'CLOSED']) {
      expect(canDeleteRequest({ status }, thanh_vien)).toBe(false);
    }
  });
});

describe('DEFAULT_BORROW_LOG_VIEW', () => {
  it('Nhật ký mượn mở ra ở bảng phiếu, khớp nút lọc nhanh "Tất cả" đang đếm phiếu', () => {
    expect(DEFAULT_BORROW_LOG_VIEW).toBe('REQUEST');
  });
});

describe('returnLinkProblem — link Nhận trả trỏ phiếu không mở được', () => {
  it('phiếu chưa giao không bị báo là "đã nhận trả xong"', () => {
    const text = returnLinkProblem({ request_code: 'REQ-1', status: 'PREPARING' });
    expect(text).toMatch(/chưa bàn giao/);
    expect(text).not.toMatch(/đã nhận trả xong/);
    expect(text).toMatch(/\(đang chuẩn bị\)/);
    expect(text).not.toMatch(/đang đang/);
    expect(returnLinkProblem({ request_code: 'REQ-2', status: 'PENDING_APPROVAL' })).toMatch(
      /chưa bàn giao \(chờ duyệt\)/,
    );
  });

  it('phiếu đã đóng và phiếu không tồn tại có câu riêng', () => {
    expect(returnLinkProblem({ request_code: 'REQ-3', status: 'CLOSED' })).toMatch(
      /đã nhận trả xong/,
    );
    expect(returnLinkProblem(null)).toMatch(/Không tìm thấy phiếu/);
    expect(returnLinkProblem({ request_code: 'REQ-4', status: 'CANCELLED' })).toMatch(/Đã huỷ/);
  });
});
