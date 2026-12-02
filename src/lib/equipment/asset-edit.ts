import { UpdateAssetPayload } from './api';

/** Ảnh chụp máy ở mức mà form sửa cần biết. */
export interface EditableAsset {
  asset_code: string;
  serial_number: string;
  status: string;
  condition: string;
  model: { id: string };
  location: { id: string } | null;
}

export interface AssetEditForm {
  modelId: string;
  serialNumber: string;
  /** Chuỗi rỗng nghĩa là người dùng chọn "chưa xếp chỗ". */
  locationId: string;
  condition: string;
  status: string;
  note: string;
  conditionPercent?: number | null;
  conditionPercentTouched?: boolean;
}

/** Ghép gọn % độ mới (khi người dùng có chỉnh) với ghi chú tự do mà không ghi đè mất ghi chú. */
export function composeAssetEditNote(
  note: string,
  conditionPercent?: number | null,
  conditionPercentTouched?: boolean,
): string {
  const cleanNote = note.trim();
  const hasPercent =
    Boolean(conditionPercentTouched) &&
    typeof conditionPercent === 'number' &&
    Number.isFinite(conditionPercent) &&
    conditionPercent >= 1 &&
    conditionPercent <= 100;
  const percentText = hasPercent ? `Độ mới: ${Math.round(conditionPercent!)}%` : '';

  if (percentText && cleanNote) return `${percentText} · ${cleanNote}`;
  if (percentText) return percentText;
  return cleanNote;
}

/** Đồng bộ tình trạng vật lý khi đổi trạng thái thủ công để khớp quy tắc kiểm tra của BE. */
export function syncConditionForStatusChange(
  nextStatus: string,
  currentCondition: string,
  originalCondition?: string,
): string {
  if (nextStatus === 'BROKEN') return 'BROKEN';
  // Lỡ chọn Hỏng rồi đổi ý: trả tình trạng về như lúc mở form, không để kẹt ở Hỏng.
  if (currentCondition === 'BROKEN' && originalCondition && originalCondition !== 'BROKEN') return originalCondition;
  // Không tự nâng tình trạng khi về Sẵn sàng: tránh lách luật Hỏng → Sẵn sàng.
  return currentCondition;
}

/** Chỉ gửi những trường thật sự thay đổi lên API sửa thiết bị. */
export function buildUpdatePayload(asset: EditableAsset, form: AssetEditForm): UpdateAssetPayload {
  const payload: UpdateAssetPayload = {};

  if (form.modelId && form.modelId !== asset.model.id) payload.modelId = form.modelId;

  const serial = form.serialNumber.trim();
  if (serial && serial !== asset.serial_number) payload.serialNumber = serial;

  const currentLocationId = asset.location?.id ?? '';
  if (form.locationId !== currentLocationId) payload.locationId = form.locationId;

  if (form.condition && form.condition !== asset.condition) payload.condition = form.condition;
  if (form.status && form.status !== asset.status) payload.status = form.status;

  const note = composeAssetEditNote(form.note, form.conditionPercent, form.conditionPercentTouched);
  if (note) payload.note = note;

  return payload;
}

const DELETE_BLOCKERS: Record<string, string> = {
  ON_LOAN: 'Thiết bị đang được mượn, phải nhận lại trước khi xoá.',
  POST_RETURN_CHECK:
    'Thiết bị đang chờ kiểm tra sau trả. Kết luận kiểm tra xong mới xoá được — xoá lúc này là mất manh mối của lần hỏng gần nhất.',
  DISPOSED: 'Thiết bị đã thanh lý rồi.',
};

export function deleteBlockReason(asset: Pick<EditableAsset, 'status'>): string | null {
  return DELETE_BLOCKERS[asset.status] ?? null;
}
