import {
  canCloseEquipmentModalOnBackdrop,
  canCloseEquipmentModalOnEscape,
} from '../modal-behavior';

describe('modal-behavior — Quy tắc đóng hộp thoại MEMS', () => {
  it('cho phép đóng bằng phím Escape khi đang mở và không bận lưu', () => {
    expect(canCloseEquipmentModalOnEscape({ open: true, busy: false })).toBe(true);
    expect(canCloseEquipmentModalOnEscape({ open: true, busy: true })).toBe(false);
    expect(canCloseEquipmentModalOnEscape({ open: false, busy: false })).toBe(false);
  });

  it('chặn đóng khi bấm vào nền mờ nếu đang lưu, có dữ liệu dở hoặc là modal nhập form', () => {
    expect(
      canCloseEquipmentModalOnBackdrop({
        open: true,
        busy: false,
        dirty: false,
        allowBackdropClose: false,
      }),
    ).toBe(false);

    expect(
      canCloseEquipmentModalOnBackdrop({
        open: true,
        busy: true,
        dirty: false,
        allowBackdropClose: true,
      }),
    ).toBe(false);

    expect(
      canCloseEquipmentModalOnBackdrop({
        open: true,
        busy: false,
        dirty: true,
        allowBackdropClose: true,
      }),
    ).toBe(false);

    expect(
      canCloseEquipmentModalOnBackdrop({
        open: true,
        busy: false,
        dirty: false,
        allowBackdropClose: true,
      }),
    ).toBe(true);
  });
});

describe('Esc khi đang nhập dở', () => {
  it('không đóng hộp thoại khi đã có dữ liệu nhập, tránh mất mô tả sự cố/ghi chú', () => {
    expect(canCloseEquipmentModalOnEscape({ open: true, busy: false, dirty: true })).toBe(false);
    expect(canCloseEquipmentModalOnEscape({ open: true, busy: false, dirty: false })).toBe(true);
  });
});
