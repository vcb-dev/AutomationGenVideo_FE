import { BorrowPurpose } from './api';

export const QR_DRAFT_STORAGE_KEY = 'mems_qr_draft_v1';

export const QR_SESSION_EXPIRED_MESSAGE =
  'Phiên tạo phiếu qua QR đã hết hạn. Hãy quét lại mã QR mới trên máy tính — thông tin bạn vừa nhập trên điện thoại này sẽ được điền lại.';

/** Nháp lưu theo người đứng tên phiếu để quét mã mới (mở tab mới) vẫn khôi phục được. */
function draftKey(ownerKey: string): string {
  return `${QR_DRAFT_STORAGE_KEY}:${ownerKey.trim().toLowerCase()}`;
}

export interface QrBorrowDraftLine {
  modelId: string;
  quantity: number;
  note?: string;
}

export interface QrBorrowDraftInput {
  project: string;
  place: string;
  purpose: BorrowPurpose;
  fromTime: string;
  toTime: string;
  note: string;
  lines: QrBorrowDraftLine[];
  /** Khoá chống gửi trùng của lần gửi dở, giữ qua lần tải lại trang. */
  clientRequestId?: string;
}

export interface QrBorrowDraft extends QrBorrowDraftInput {
  savedAt: number;
}

/** Kiểm tra nháp có chứa dữ liệu người dùng đã nhập hay chưa. */
export function hasMeaningfulQrDraft(draft: QrBorrowDraftInput): boolean {
  if (draft.project.trim() || draft.place.trim() || draft.note.trim()) return true;
  if (draft.fromTime || draft.toTime) return true;
  if (draft.purpose === 'PERSONAL') return true;
  return draft.lines.some((line) => Boolean(line.modelId) || line.quantity > 1 || Boolean(line.note?.trim()));
}

/** Tự động lưu nháp phiếu mượn trên điện thoại vào localStorage của trình duyệt. */
export function saveQrBorrowDraft(draft: QrBorrowDraftInput, ownerKey: string, now: number = Date.now()): void {
  try {
    if (!hasMeaningfulQrDraft(draft)) {
      localStorage.removeItem(draftKey(ownerKey));
      return;
    }
    const payload: QrBorrowDraft = {
      project: draft.project,
      place: draft.place,
      purpose: draft.purpose === 'PERSONAL' ? 'PERSONAL' : 'WORK',
      fromTime: draft.fromTime,
      toTime: draft.toTime,
      note: draft.note,
      lines: draft.lines.map((l) => ({
        modelId: l.modelId || '',
        quantity: Math.max(1, Number(l.quantity) || 1),
        ...(l.note?.trim() ? { note: l.note.trim() } : {}),
      })),
      ...(draft.clientRequestId ? { clientRequestId: draft.clientRequestId } : {}),
      savedAt: now,
    };
    localStorage.setItem(draftKey(ownerKey), JSON.stringify(payload));
  } catch {
    // Bỏ qua nếu trình duyệt chặn quyền ghi bộ nhớ tạm.
  }
}

/** Đọc lại bản nháp phiếu mượn QR của người dùng trên trình duyệt này. */
export function loadQrBorrowDraft(ownerKey: string): QrBorrowDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(ownerKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QrBorrowDraft>;
    if (!parsed || typeof parsed !== 'object') return null;

    const draft: QrBorrowDraft = {
      project: typeof parsed.project === 'string' ? parsed.project : '',
      place: typeof parsed.place === 'string' ? parsed.place : '',
      purpose: parsed.purpose === 'PERSONAL' ? 'PERSONAL' : 'WORK',
      fromTime: typeof parsed.fromTime === 'string' ? parsed.fromTime : '',
      toTime: typeof parsed.toTime === 'string' ? parsed.toTime : '',
      note: typeof parsed.note === 'string' ? parsed.note : '',
      lines: Array.isArray(parsed.lines)
        ? parsed.lines.map((l) => ({
            modelId: typeof l?.modelId === 'string' ? l.modelId : '',
            quantity: Math.max(1, Number(l?.quantity) || 1),
            ...(typeof l?.note === 'string' && l.note.trim() ? { note: l.note.trim() } : {}),
          }))
        : [],
      ...(typeof parsed.clientRequestId === 'string' ? { clientRequestId: parsed.clientRequestId } : {}),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };

    if (!hasMeaningfulQrDraft(draft)) {
      localStorage.removeItem(draftKey(ownerKey));
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

/** Xoá nháp QR sau khi đã gửi phiếu thành công. */
export function clearQrBorrowDraft(ownerKey: string): void {
  try {
    localStorage.removeItem(draftKey(ownerKey));
  } catch {
    // Bỏ qua nếu trình duyệt chặn bộ nhớ.
  }
}
