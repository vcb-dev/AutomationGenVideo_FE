export interface LineAvailabilityState {
  modelId: string;
  checking: boolean;
  availability: { enough: boolean } | null;
}

/** Chỉ gửi được khi mọi dòng đã chọn model đều đã kiểm xong và đủ máy. */
export function allLinesHaveEnough(lines: LineAvailabilityState[]): boolean {
  const filled = lines.filter((l) => l.modelId);
  return filled.length > 0 && filled.every((l) => !l.checking && l.availability?.enough === true);
}

/** Lý do khoảng mượn chưa hợp lệ, null là hợp lệ; chưa chọn đủ hai mốc thì chưa báo gì. */
export function rangeProblem(
  fromTime: string,
  toTime: string,
  now: Date = new Date(),
  maxBorrowDays?: number,
): string | null {
  if (!fromTime || !toTime) return null;
  const from = new Date(fromTime);
  const to = new Date(toTime);
  if (to.getTime() <= from.getTime()) return 'Thời điểm trả phải sau thời điểm nhận.';
  if (to.getTime() <= now.getTime()) return 'Thời điểm trả đã qua, chọn lại khoảng mượn.';
  if (maxBorrowDays && to.getTime() - from.getTime() > maxBorrowDays * 24 * 60 * 60 * 1000) {
    return `Thời hạn mượn tối đa là ${maxBorrowDays} ngày cho mỗi phiếu.`;
  }
  return null;
}

/** Mã phiếu trong câu 409 "đã được tạo từ lần gửi trước với nội dung khác"; null nếu là 409 khác (vd hết máy). */
export function duplicateRequestCode(message: string): string | null {
  if (!message.includes('từ lần gửi trước')) return null;
  return message.match(/REQ-\d{8}-\d+/)?.[0] ?? null;
}
