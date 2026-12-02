/**
 * Quy tắc đóng hộp thoại trong phân hệ Thiết bị Media (MEMS).
 */

export interface EquipmentModalRuleInput {
  open: boolean;
  busy?: boolean;
  dirty?: boolean;
  allowBackdropClose?: boolean;
}

/** Escape chỉ đóng khi không bận gửi và chưa nhập dở; đang nhập thì phải bấm nút đóng cho chắc. */
export function canCloseEquipmentModalOnEscape(input: Pick<EquipmentModalRuleInput, 'open' | 'busy' | 'dirty'>): boolean {
  return Boolean(input.open && !input.busy && !input.dirty);
}

/** Chặn đóng khi bấm vào nền mờ nếu đang lưu, đang nhập dở hoặc hộp thoại là form nhập liệu. */
export function canCloseEquipmentModalOnBackdrop(input: EquipmentModalRuleInput): boolean {
  if (!input.open || input.busy || input.dirty) return false;
  return Boolean(input.allowBackdropClose);
}
