'use client';

import { useCallback, useEffect } from 'react';
import {
  EquipmentModalRuleInput,
  canCloseEquipmentModalOnBackdrop,
  canCloseEquipmentModalOnEscape,
} from './modal-behavior';

export interface UseEquipmentModalOptions extends EquipmentModalRuleInput {
  onClose: () => void;
}

/** Hook chuẩn hoá phím Escape và chặn đóng nhầm khi bấm nền cho toàn bộ modal MEMS. */
export function useEquipmentModal({
  open,
  busy = false,
  dirty = false,
  allowBackdropClose = false,
  onClose,
}: UseEquipmentModalOptions) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!canCloseEquipmentModalOnEscape({ open, busy, dirty })) return;
      event.stopPropagation();
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, dirty, onClose]);

  const onBackdropClick = useCallback(() => {
    if (canCloseEquipmentModalOnBackdrop({ open, busy, dirty, allowBackdropClose })) {
      onClose();
    }
  }, [open, busy, dirty, allowBackdropClose, onClose]);

  return { onBackdropClick };
}
