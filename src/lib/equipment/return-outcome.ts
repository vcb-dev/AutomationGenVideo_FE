export interface ReturnItem {
  code: string;
  /** Người mượn có mang máy này tới hôm nay không. */
  selected: boolean;
  conditionBefore: string;
  conditionAfter: string;
  photoCount: number;
  accessories: boolean[];
  /** Phụ kiện bắt buộc hay không, cùng thứ tự với `accessories`. Bỏ trống coi là bắt buộc. */
  accessoryRequired?: boolean[];
  /** Phụ kiện đã thiếu từ lúc giao, cùng thứ tự với `accessories`. */
  accessoryMissingAtHandover?: boolean[];
  /** Kho chốt mất máy: máy không về, đóng dòng không cần ảnh. */
  lost?: boolean;
  /** Trạng thái hiện tại của máy (LOST nếu đã bị báo mất). */
  assetStatus?: string;
  /** Phiếu đã quá hạn trả. */
  overdue?: boolean;
}

export interface ReturnedUnit {
  code: string;
  /** Trạng thái máy sau khi nhận lại — BR-42 quyết định giữa hai giá trị này. */
  nextStatus: 'AVAILABLE' | 'POST_RETURN_CHECK' | 'LOST';
  /** Có phải mở bản ghi sự cố gắn với người mượn hay không. */
  opensIncident: boolean;
  missingAccessories: string[];
}

export interface ReturnOutcome {
  canConfirm: boolean;
  selectedCount: number;
  unitsMissingPhoto: string[];
  /** Trả đủ thì phiếu đóng, thiếu một máy cũng vẫn là trả một phần. */
  requestStatus: 'CLOSED' | 'PARTIALLY_RETURNED';
  units: ReturnedUnit[];
}

/** Thang tình trạng, KHỚP `CONDITION_RANK` ở `return-rules.util.ts` BE; Tốt và Đã qua sử dụng cùng bậc. */
const CONDITION_RANK: Record<string, number> = { GOOD: 0, USED: 0, NEEDS_CHECK: 1, IN_MAINTENANCE: 2, BROKEN: 3 };

// Tình trạng lạ coi như mức xấu nhất: thà bắt kiểm tra thừa còn hơn cho máy hỏng về kệ.
const rank = (condition: string) => CONDITION_RANK[condition] ?? 4;

/**
 * BR-42: kết luận của khâu nhận lại thiết bị, tính trước trên máy người dùng để hiện ngay.
 *
 * Máy tệ đi so với lúc giao thì KHÔNG được về thẳng Sẵn sàng — phải qua Kiểm tra sau trả và mở
 * một bản ghi sự cố. Cho về Sẵn sàng ngay là người mượn kế tiếp lãnh hậu quả, và không còn ai
 * quy được trách nhiệm cho lần làm hỏng.
 *
 * Thiếu phụ kiện cũng bắt máy đi kiểm tra: thiếu pin hay sạc thì máy vẫn nguyên vẹn nhưng
 * chưa cho mượn tiếp được.
 */
export function returnOutcome(
  items: ReturnItem[],
  accessoryNames: Record<string, string[]>,
): ReturnOutcome {
  const selected = items.filter((i) => i.selected);
  const unitsMissingPhoto = selected.filter((i) => !i.lost && i.photoCount < 1).map((i) => i.code);

  const units: ReturnedUnit[] = selected.map((item) => {
    if (item.lost) {
      return { code: item.code, nextStatus: 'LOST', opensIncident: true, missingAccessories: [] };
    }
    const worse = rank(item.conditionAfter) > rank(item.conditionBefore);
    const names = accessoryNames[item.code] ?? [];
    const missingIndexes = item.accessories.flatMap((present, index) => (present ? [] : [index]));
    const isRequired = (index: number) => item.accessoryRequired?.[index] !== false;
    const requiredMissing = missingIndexes.filter(isRequired);
    // Khớp BE: chỉ phụ kiện bắt buộc mất trong lúc mượn mới quy cho người mượn.
    const lostDuringLoan = requiredMissing.filter((index) => !item.accessoryMissingAtHandover?.[index]);
    // Chỉ kể món thiếu trong lúc mượn; món đã thiếu từ lúc giao không phải chuyện của lượt trả này.
    const missingAccessories = missingIndexes
      .filter((index) => !item.accessoryMissingAtHandover?.[index])
      .map((index) => names[index] ?? `Phụ kiện ${index + 1}`);

    return {
      code: item.code,
      nextStatus: worse || requiredMissing.length > 0 || item.assetStatus === 'LOST' ? 'POST_RETURN_CHECK' : 'AVAILABLE',
      opensIncident: worse || lostDuringLoan.length > 0 || Boolean(item.overdue),
      missingAccessories,
    };
  });

  return {
    canConfirm: selected.length > 0 && unitsMissingPhoto.length === 0,
    selectedCount: selected.length,
    unitsMissingPhoto,
    requestStatus: selected.length === items.length ? 'CLOSED' : 'PARTIALLY_RETURNED',
    units,
  };
}

/** Tóm tắt phụ kiện lúc giao theo biên bản, để không ghi "đủ" khi lúc giao đã thiếu. */
export function handoverAccessorySummary(missingAtHandover: boolean[]): string {
  const total = missingAtHandover.length;
  if (total === 0) return 'Không có phụ kiện';
  const missing = missingAtHandover.filter(Boolean).length;
  return missing === 0 ? `Đủ ${total} món` : `Thiếu ${missing}/${total} món`;
}

/** Ghép gọn ghi chú nhận trả của từng máy với chuỗi Độ mới (nếu người dùng có chỉnh). */
export function buildReturnUnitNote(
  note: string,
  conditionPercent: number,
  conditionPercentTouched: boolean,
): string | undefined {
  const cleanNote = note.trim();
  const hasPercent =
    conditionPercentTouched &&
    Number.isFinite(conditionPercent) &&
    conditionPercent >= 1 &&
    conditionPercent <= 100;
  const percentText = hasPercent ? `Độ mới: ${Math.round(conditionPercent)}%` : '';

  if (percentText && cleanNote) return `${percentText} · ${cleanNote}`;
  if (percentText) return percentText;
  if (cleanNote) return cleanNote;
  return undefined;
}

/** Định dạng nhãn nút chọn phiếu trên bàn Nhận trả: Mã phiếu · Tên người mượn · Dự án. */
export function formatReturnCandidateLabel(req: {
  request_code: string;
  owner_name?: string | null;
  project?: string | null;
}): string {
  const owner = (req.owner_name || '').trim() || 'Người mượn';
  const project = (req.project || '').trim();
  return project ? `${req.request_code} · ${owner} · ${project}` : `${req.request_code} · ${owner}`;
}

/** Chọn phiếu tiếp theo sau khi lưu biên bản: phiếu liền sau phiếu vừa đóng theo thứ tự cũ. */
export function pickNextReturnCandidate<T extends { id: string }>(
  candidates: T[],
  currentId: string,
  wasClosed: boolean,
  previousOrder: string[] = [],
): T | null {
  if (candidates.length === 0) return null;
  if (!wasClosed) {
    return candidates.find((c) => c.id === currentId) ?? candidates[0];
  }
  const remaining = candidates.filter((c) => c.id !== currentId);
  if (remaining.length === 0) return null;
  const position = previousOrder.indexOf(currentId);
  if (position >= 0) {
    for (const id of [...previousOrder.slice(position + 1), ...previousOrder.slice(0, position).reverse()]) {
      const hit = remaining.find((c) => c.id === id);
      if (hit) return hit;
    }
  }
  return remaining[0];
}
