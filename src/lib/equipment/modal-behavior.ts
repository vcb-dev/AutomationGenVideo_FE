/**
 * Quy tắc đóng hộp thoại trong phân hệ Thiết bị Media (MEMS).
 */

export interface EquipmentModalRuleInput {
  open: boolean;
  busy?: boolean;
  dirty?: boolean;
  allowBackdropClose?: boolean;
}

/** Chỉ cho phép nhấn phím Escape để đóng khi hộp thoại đang mở và không bận gửi dữ liệu. */
export function canCloseEquipmentModalOnEscape(input: Pick<EquipmentModalRuleInput, 'open' | 'busy'>): boolean {
  return Boolean(input.open && !input.busy);
}

/** Chặn đóng khi bấm vào nền mờ nếu đang lưu, đang nhập dở hoặc hộp thoại là form nhập liệu. */
export function canCloseEquipmentModalOnBackdrop(input: EquipmentModalRuleInput): boolean {
  if (!input.open || input.busy || input.dirty) return false;
  return Boolean(input.allowBackdropClose);
}
