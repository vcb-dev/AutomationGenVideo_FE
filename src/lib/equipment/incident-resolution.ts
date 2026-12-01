import { IncidentResolution } from './request-api';

/** Danh sách kết luận xử lý sự cố thiết bị. */
export const INCIDENT_RESOLUTION_OPTIONS: { value: IncidentResolution; label: string }[] = [
  { value: 'UNDER_REVIEW', label: 'Đang xem xét' },
  { value: 'RESOLVED', label: 'Đã xử lý' },
  { value: 'WRITTEN_OFF', label: 'Cho qua' },
];

/** Chuyển sang Đã xử lý hoặc Cho qua bắt buộc phải ghi rõ cách xử lý. */
export function incidentResolutionRequiresNote(status: IncidentResolution): boolean {
  return status !== 'UNDER_REVIEW';
}

/** Kiểm tra dữ liệu trước khi đóng sự cố; trả về câu lỗi tiếng Việt hoặc null nếu hợp lệ. */
export function validateIncidentResolution(
  status: IncidentResolution,
  note: string,
): string | null {
  if (incidentResolutionRequiresNote(status) && !note.trim()) {
    return 'Ghi cách xử lý trước khi đóng sự cố.';
  }
  return null;
}

/** Chuẩn hoá payload gửi lên API PATCH /mems/incidents/:id. */
export function buildIncidentResolutionPayload(
  status: IncidentResolution,
  note: string,
): { status: IncidentResolution; note?: string } {
  const trimmed = note.trim();
  return trimmed ? { status, note: trimmed } : { status };
}
