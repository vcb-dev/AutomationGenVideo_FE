import { BorrowPurpose } from './api';
import { toLocalDateTimeValue } from './datetime-value';
import { ModelOption } from './group-models';
import { BorrowRequest } from './request-api';

export interface QuickShiftPreset {
  key: 'morning' | 'afternoon' | 'now_to_evening' | 'all_day_tomorrow';
  label: string;
  fromTime: string;
  toTime: string;
}

function formatLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Sinh dải chip chọn nhanh ca quay 1 chạm theo mốc thời gian hiện tại của máy. */
export function buildQuickShiftPresets(now: Date = new Date()): QuickShiftPreset[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const today = new Date(y, m, d);
  const tomorrow = new Date(y, m, d + 1);
  const todayStr = formatLocalDate(today);
  const tomorrowStr = formatLocalDate(tomorrow);

  const morningStartToday = new Date(y, m, d, 8, 30, 0, 0);
  const afternoonStartToday = new Date(y, m, d, 13, 30, 0, 0);
  const workStartToday = new Date(y, m, d, 8, 0, 0, 0);
  // Còn ít nhất 30 phút trước 18:00 thì vẫn mời chọn "Từ giờ đến 18:00".
  const workCutoffToday = new Date(y, m, d, 17, 30, 0, 0);

  const presets: QuickShiftPreset[] = [];

  const isBeforeMorning = now.getTime() < morningStartToday.getTime();
  const morningDate = isBeforeMorning ? todayStr : tomorrowStr;
  presets.push({
    key: 'morning',
    label: isBeforeMorning ? 'Ca sáng (08:30–12:00)' : 'Ca sáng mai (08:30–12:00)',
    fromTime: `${morningDate}T08:30`,
    toTime: `${morningDate}T12:00`,
  });

  const isBeforeAfternoon = now.getTime() < afternoonStartToday.getTime();
  const afternoonDate = isBeforeAfternoon ? todayStr : tomorrowStr;
  presets.push({
    key: 'afternoon',
    label: isBeforeAfternoon ? 'Ca chiều (13:30–18:00)' : 'Ca chiều mai (13:30–18:00)',
    fromTime: `${afternoonDate}T13:30`,
    toTime: `${afternoonDate}T18:00`,
  });

  if (now.getTime() >= workStartToday.getTime() && now.getTime() <= workCutoffToday.getTime()) {
    const stepMs = 15 * 60 * 1000;
    const rounded = new Date(Math.ceil(now.getTime() / stepMs) * stepMs);
    const fromVal = toLocalDateTimeValue(rounded);
    const timePart = fromVal.slice(11, 16);
    presets.push({
      key: 'now_to_evening',
      label: `Từ giờ đến 18:00 (${timePart}–18:00)`,
      fromTime: fromVal,
      toTime: `${todayStr}T18:00`,
    });
  }

  presets.push({
    key: 'all_day_tomorrow',
    label: 'Cả ngày mai (08:30–18:00)',
    fromTime: `${tomorrowStr}T08:30`,
    toTime: `${tomorrowStr}T18:00`,
  });

  return presets;
}

export interface ClonedBorrowLine {
  modelId: string;
  quantity: number;
  note?: string;
}

export interface ClonedRequestDraft {
  project: string;
  place: string;
  purpose: BorrowPurpose;
  note: string;
  lines: ClonedBorrowLine[];
  skippedModelNames: string[];
  notice: string;
  hasSkippedModels: boolean;
}

/** Dựng dữ liệu điền sẵn từ một phiếu mượn cũ cho tính năng "Mượn lại". */
export function buildClonedRequestDraft(
  source: Pick<
    BorrowRequest,
    'request_code' | 'project' | 'place' | 'purpose' | 'note' | 'lines'
  >,
  availableModels: Pick<ModelOption, 'id'>[],
): ClonedRequestDraft {
  const availableIds = new Set(availableModels.map((m) => m.id));
  const mergedByModel = new Map<string, ClonedBorrowLine>();
  const skippedSet = new Set<string>();

  for (const line of source.lines ?? []) {
    const modelId = line.model_id || line.model?.id || '';
    const modelName = line.model?.name || 'Thiết bị cũ';
    if (!modelId || !availableIds.has(modelId)) {
      skippedSet.add(modelName);
      continue;
    }
    const existing = mergedByModel.get(modelId);
    const qty = Math.max(1, Number(line.quantity) || 1);
    // Không chép ghi chú dòng: form không có ô để người dùng thấy và sửa nó.
    if (existing) {
      existing.quantity += qty;
    } else {
      mergedByModel.set(modelId, { modelId, quantity: qty });
    }
  }

  const lines = Array.from(mergedByModel.values());
  const skippedModelNames = Array.from(skippedSet);
  const hasSkippedModels = skippedModelNames.length > 0;

  let notice: string;
  if (hasSkippedModels && lines.length > 0) {
    notice = `Đã điền sẵn từ phiếu ${source.request_code}. Bỏ qua ${skippedModelNames.join(', ')} vì model không còn khả dụng trong kho — hãy chọn khung giờ mới để gửi phiếu.`;
  } else if (hasSkippedModels && lines.length === 0) {
    notice = `Đã sao chép thông tin chung từ phiếu ${source.request_code}, nhưng model cũ (${skippedModelNames.join(', ')}) đã ngừng dùng. Vui lòng chọn thiết bị và khung giờ mới.`;
  } else {
    notice = `Đã điền sẵn thông tin và thiết bị từ phiếu ${source.request_code}. Chỉ cần chọn khung giờ nhận – trả mới là gửi được ngay!`;
  }
  if (source.purpose === 'PERSONAL') {
    notice += ' Phiếu gốc là mượn việc riêng nên cần hai chữ ký (leader rồi admin).';
  }

  return {
    project: source.project || '',
    place: source.place || '',
    purpose: source.purpose === 'PERSONAL' ? 'PERSONAL' : 'WORK',
    note: source.note || '',
    lines,
    skippedModelNames,
    notice,
    hasSkippedModels,
  };
}
