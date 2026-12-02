'use client';

import { useEffect, useRef, useState } from 'react';
import { Asset, deleteAsset } from '@/lib/equipment/api';
import { deleteBlockReason } from '@/lib/equipment/asset-edit';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { fetchAssetBorrowHistory } from '@/lib/equipment/request-api';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';

interface DeleteAssetDialogProps {
  asset: Asset;
  onClose: () => void;
  onDeleted: () => void;
}

/** Hộp thoại xác nhận trước khi xoá hẳn một thiết bị khỏi kho. */
export function DeleteAssetDialog({ asset, onClose, onDeleted }: DeleteAssetDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const blocked = deleteBlockReason(asset);
  const [loanCode, setLoanCode] = useState<string | null>(null);

  // Máy đang mượn: nêu đúng phiếu đang giữ máy để kho biết phải nhận trả phiếu nào.
  useEffect(() => {
    if (asset.status !== 'ON_LOAN') return;
    fetchAssetBorrowHistory(asset.id)
      .then((rows) => setLoanCode(rows.find((r) => !r.returnedAt)?.requestCode ?? null))
      .catch(() => undefined);
  }, [asset.id, asset.status]);

  const { onBackdropClick } = useEquipmentModal({
    open: true,
    busy: deleting,
    allowBackdropClose: true,
    onClose,
  });

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setDeleting(true);
    setError('');
    try {
      await deleteAsset(asset.asset_code);
      onDeleted();
    } catch (e) {
      setError(apiErrorMessage(e, 'Không xoá được. Kiểm tra kết nối rồi thử lại.'));
    } finally {
      busyRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onBackdropClick}
    >
      <div
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {blocked ? 'Chưa xoá được thiết bị' : 'Xoá thiết bị khỏi kho?'}
          </h2>
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            aria-label="Đóng"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
          >
            ✕
          </button>
        </div>

        <div className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {asset.asset_code}
            </span>{' '}
            — {asset.model.name}
          </p>

          {blocked ? (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">
              {blocked}
              {loanCode && (
                <>
                  {' '}
                  Máy đang thuộc phiếu <b className="font-mono">{loanCode}</b> — vào màn Nhận trả
                  của phiếu đó.
                </>
              )}
            </p>
          ) : (
            <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-white/[0.04]">
              Máy sẽ bị <strong>xoá hẳn</strong> khỏi hệ thống, kèm ảnh, nhật ký vòng đời, biên bản
              giao/nhận và sự cố của chính máy này. Không khôi phục được.
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-red-700 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}
        </div>

        <footer className="mt-5 flex gap-2.5">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.05]"
          >
            {blocked ? 'Đóng' : 'Huỷ'}
          </button>
          {!blocked && (
            <button
              type="button"
              onClick={confirm}
              disabled={deleting}
              className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {deleting ? 'Đang xoá…' : 'Xoá thiết bị'}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
