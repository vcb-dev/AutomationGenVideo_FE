/**
 * Màn Kiểm tra: kết luận cho máy đang nằm ở bàn nhận.
 *
 * Đây là mắt xích DUY NHẤT đưa một chiếc máy trở lại `AVAILABLE`. Thiếu nó thì máy vừa nhập kho
 * khai tình trạng xấu và máy trả về bị trầy đều nằm lại vĩnh viễn — kho cứ hao dần mà không ai
 * thấy máy biến đi đâu. BE đã có `GET /mems/pending-inspection` và `POST /assets/:code/inspect`
 * từ lâu nhưng chưa màn nào gọi tới.
 *
 * Phần thuần tách ra khỏi màn hình để test được: câu chữ ở đây quyết định thủ kho hiểu đúng hay
 * sai HỆ QUẢ của nút mình sắp bấm, mà một trong ba lựa chọn có tác dụng phụ (sinh lệnh bảo trì).
 */

export type InspectResult = 'AVAILABLE' | 'UNDER_MAINTENANCE' | 'BROKEN';

export interface PendingReason {
  label: string;
  hint: string;
  tone: 'intake' | 'postReturn';
}

/**
 * Vì sao chiếc máy này đang chờ kết luận.
 *
 * Hai lối vào bàn kiểm tra khác hẳn nhau về trách nhiệm: máy mới nhập thì chưa ai đụng vào, còn
 * máy trả về thì có người vừa cầm nó đi và có thể có bản ghi sự cố kèm theo. Gộp chung một nhãn
 * là làm mất đúng thông tin người kiểm tra cần trước khi kết luận.
 */
export function pendingReason(
  status: string,
  lastReturn?: { note?: string | null; incidents?: { kind: string }[] } | null,
  lastEvent?: { kind: string; detail?: string | null } | null,
): PendingReason {
  if (status === 'PENDING_INSPECTION' && lastEvent?.kind === 'CONDITION_CHANGED') {
    return {
      label: 'Chuyển tay sang Chờ kiểm tra',
      hint: lastEvent.detail?.trim() || 'Kho chuyển máy sang Chờ kiểm tra ở form Sửa thiết bị.',
      tone: 'intake',
    };
  }
  const reportedLost =
    lastReturn?.incidents?.some((incident) => incident.kind === 'LOST') || /báo mất/i.test(lastReturn?.note ?? '');
  if (status === 'POST_RETURN_CHECK' && reportedLost) {
    return {
      label: 'Báo mất rồi mang về được',
      hint: 'Máy từng bị báo mất trong lượt mượn này. Đối chiếu tình trạng, rồi vào Nhật ký mượn xử lý sự cố mất máy còn mở.',
      tone: 'postReturn',
    };
  }
  if (status === 'POST_RETURN_CHECK') {
    return {
      label: 'Trả về, chờ đối chiếu',
      hint: 'Máy tệ đi so với lúc giao, hoặc thiếu phụ kiện khi trả.',
      tone: 'postReturn',
    };
  }
  return {
    label: 'Mới nhập, chờ kiểm',
    hint: 'Khai tình trạng không phải Tốt hoặc Đã qua sử dụng lúc nhập kho.',
    tone: 'intake',
  };
}

export interface InspectResultOption {
  value: InspectResult;
  label: string;
  /** Nói thẳng chuyện gì xảy ra sau khi bấm — nhất là tác dụng phụ. */
  consequence: string;
}

export const INSPECT_RESULT_OPTIONS: InspectResultOption[] = [
  {
    value: 'AVAILABLE',
    label: 'Đạt — cho về kệ',
    consequence: 'Máy trở lại Sẵn sàng và được tính vào số khả dụng ngay.',
  },
  {
    value: 'UNDER_MAINTENANCE',
    label: 'Đưa đi bảo trì',
    consequence:
      'Sinh một lệnh bảo trì bỏ ngỏ điểm kết thúc — máy bận cho tới khi có người đóng lệnh đó.',
  },
  {
    value: 'BROKEN',
    label: 'Hỏng',
    consequence: 'Máy bị loại khỏi số khả dụng, không cho mượn cho tới khi có kết luận khác.',
  },
];

/** Tình trạng còn cho về kệ được. */
export const SHELF_READY_CONDITIONS = ['GOOD', 'USED'];

/** Nhãn tiếng Việt rõ nghĩa cho ô chọn tình trạng sau kiểm tra (không kèm mã enum tiếng Anh). */
export const INSPECTION_CONDITION_OPTIONS: { value: string; label: string }[] = [
  { value: 'GOOD', label: 'Tốt' },
  { value: 'USED', label: 'Đã qua sử dụng' },
  { value: 'NEEDS_CHECK', label: 'Cần kiểm tra' },
  { value: 'IN_MAINTENANCE', label: 'Bảo trì' },
  { value: 'BROKEN', label: 'Hỏng' },
];

/**
 * Tình trạng điền sẵn theo kết luận, người kiểm tra vẫn sửa được.
 *
 * Cho về kệ mà máy đang xấu thì để trống, bắt người kiểm tự chọn Tốt/Đã dùng: tự nâng lên là để
 * máy hỏng lên kệ chỉ bằng một cú bấm.
 */
export function suggestedCondition(result: InspectResult, current: string): string {
  if (result === 'BROKEN') return 'BROKEN';
  if (result === 'UNDER_MAINTENANCE') return 'IN_MAINTENANCE';
  return SHELF_READY_CONDITIONS.includes(current) ? current : '';
}

export interface ConclusionDraft {
  result: InspectResult | null;
  condition: string;
  note: string;
}

/** Lý do chưa ghi được kết luận, null là ghi được. */
export function conclusionProblem(draft: ConclusionDraft): string | null {
  if (!draft.result) return 'Chọn kết luận cho máy này.';
  if (!draft.condition) return 'Chọn tình trạng sau kiểm.';
  if (draft.result === 'AVAILABLE' && !SHELF_READY_CONDITIONS.includes(draft.condition)) {
    return 'Cho về kệ thì tình trạng phải là Tốt hoặc Đã qua sử dụng.';
  }
  if (requiresNote(draft.result) && !draft.note.trim()) {
    return 'Kết luận Bảo trì phải nêu lý do, nó thành nội dung của lệnh bảo trì.';
  }
  return null;
}

export interface AffectedRequests {
  affected_requests?: string[];
  /** Phiếu đã ghim chính máy này và vừa bị gỡ ra. */
  unpinned_requests?: string[];
  /** Phiếu chưa ghim máy nào, nay thiếu máy vì model bớt một chiếc dùng được. */
  shortage_requests?: string[];
}

/** Câu báo sau khi máy rời khỏi số khả dụng: phiếu bị gỡ máy và phiếu thiếu máy là hai việc khác nhau. */
export function affectedRequestsNotice(result: AffectedRequests | undefined): string {
  if (!result) return '';
  const unpinned = result.unpinned_requests ?? (result.shortage_requests ? [] : (result.affected_requests ?? []));
  const shortage = result.shortage_requests ?? [];
  const parts: string[] = [];
  if (unpinned.length) {
    const target = unpinned.length > 1 ? 'các phiếu này' : 'phiếu này';
    parts.push(`Máy đã bị gỡ khỏi phiếu ${unpinned.join(', ')} — vào màn Bàn giao gán máy khác cho ${target}.`);
  }
  if (shortage.length) {
    parts.push(`Phiếu ${shortage.join(', ')} giờ thiếu máy cùng model — xem lại trước khi duyệt hoặc chuẩn bị.`);
  }
  return parts.length ? ` ${parts.join(' ')}` : '';
}

/** Kết luận Bảo trì bắt buộc nêu lý do: nó thành nội dung của lệnh bảo trì vừa sinh ra. */
export function requiresNote(result: InspectResult | null): boolean {
  return result === 'UNDER_MAINTENANCE';
}
