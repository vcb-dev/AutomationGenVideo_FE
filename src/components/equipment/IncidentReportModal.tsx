'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadRequestPhoto } from '@/lib/equipment/api';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { compressImage } from '@/lib/equipment/image-compressor';
import type { PhotoItem } from '@/lib/equipment/photo-item';
import {
  INCIDENT_KIND_LABEL,
  REPORTABLE_INCIDENT_KINDS,
  ReportableIncidentKind,
  handedOverAssets,
} from '@/lib/equipment/extension-incident-helpers';
import { BorrowRequest, fetchRequest, reportIncident } from '@/lib/equipment/request-api';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';

const MAX_PHOTOS = 3;

const KIND_HINT: Record<ReportableIncidentKind, string> = {
  CONDITION_WORSENED: 'Rơi, vỡ, xước, chập chờn…',
  MISSING_ACCESSORY: 'Mất sạc, pin, nắp, dây…',
};

const fieldClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-slate-800 dark:text-white';

interface IncidentReportModalProps {
  open: boolean;
  onClose: () => void;
  request: BorrowRequest | null;
  onSuccess: () => void;
}

export function IncidentReportModal({ open, onClose, request, onSuccess }: IncidentReportModalProps) {
  const [detail, setDetail] = useState<BorrowRequest | null>(null);
  const [assetId, setAssetId] = useState('');
  const [kind, setKind] = useState<ReportableIncidentKind>('CONDITION_WORSENED');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const photosRef = useRef<PhotoItem[]>([]);
  photosRef.current = photos;
  useEffect(
    () => () => {
      photosRef.current.forEach((p) => {
        if (p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
      });
    },
    [],
  );

  const { onBackdropClick } = useEquipmentModal({
    open: Boolean(open && request),
    busy: loading,
    dirty: description.trim() !== '' || photos.length > 0,
    allowBackdropClose: false,
    onClose,
  });

  useEffect(() => {
    if (!open || !request) return;
    setDetail(null);
    setAssetId('');
    setKind('CONDITION_WORSENED');
    setDescription('');
    setPhotos((prev) => {
      prev.forEach((p) => {
        if (p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
      });
      return [];
    });
    setError('');
    fetchRequest(request.id)
      .then(setDetail)
      .catch((e: unknown) => setError(apiErrorMessage(e, 'Không đọc được danh sách máy của phiếu.')));
  }, [open, request]);

  if (!open || !request) return null;

  const assets = handedOverAssets(detail);

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list).slice(0, Math.max(0, MAX_PHOTOS - photos.length));
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError('');

    const prepared: PhotoItem[] = [];
    for (const raw of picked) {
      try {
        const compressed = await compressImage(raw);
        prepared.push({
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
          name: compressed.name,
        });
      } catch (err: unknown) {
        setError(apiErrorMessage(err, 'Ảnh không hợp lệ.'));
      }
    }
    if (prepared.length > 0) {
      setPhotos((prev) => [...prev, ...prepared].slice(0, MAX_PHOTOS));
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => {
      const target = prev[index];
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    if (!assetId) {
      setError('Chọn máy gặp sự cố.');
      return;
    }
    if (!description.trim()) {
      setError('Mô tả sự cố trước khi gửi.');
      return;
    }
    busyRef.current = true;
    setLoading(true);
    setError('');
    try {
      const photoIds: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        const item = photos[i];
        if (item.uploadedId) {
          photoIds.push(item.uploadedId);
          continue;
        }
        if (!item.file) continue;
        const saved = await uploadRequestPhoto(item.file);
        item.uploadedId = saved.id;
        photoIds.push(saved.id);
      }
      await reportIncident(request.id, {
        assetId,
        kind,
        description: description.trim(),
        photoIds: photoIds.length > 0 ? photoIds : undefined,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(apiErrorMessage(err, 'Không gửi được báo cáo sự cố.'));
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:items-center"
      onClick={onBackdropClick}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/[0.08]">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Báo sự cố thiết bị đang mượn</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phiếu mượn: <strong className="font-mono text-blue-600 dark:text-blue-400">{request.request_code}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Đóng"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs sm:text-sm">
          <div>
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Máy gặp sự cố <span className="text-red-500">*</span>
            </span>
            {!detail && !error ? (
              <p className="text-xs italic text-slate-500">Đang tải danh sách máy…</p>
            ) : assets.length === 0 ? (
              <p className="text-xs italic text-slate-500">Phiếu chưa có máy nào được giao.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setAssetId(asset.id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs transition-all ${
                      assetId === asset.id
                        ? 'border-red-500 bg-red-50 font-semibold text-red-700 dark:bg-red-500/20 dark:text-red-300'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300 dark:border-white/[0.1] dark:text-slate-300'
                    }`}
                  >
                    {asset.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">Loại sự cố</span>
            <div className="grid grid-cols-2 gap-2">
              {REPORTABLE_INCIDENT_KINDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setKind(value)}
                  className={`rounded-xl border p-2 text-center transition-all ${
                    kind === value
                      ? 'border-red-500 bg-red-50 font-bold text-red-700 dark:bg-red-500/20 dark:text-red-300'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/[0.1] dark:text-slate-300'
                  }`}
                >
                  <div className="text-xs">{INCIDENT_KIND_LABEL[value]}</div>
                  <div className="mt-0.5 text-[10px] opacity-75">{KIND_HINT[value]}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Mô tả <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              placeholder="Chuyện gì xảy ra, lúc nào, tình trạng máy hiện giờ…"
              value={description}
              maxLength={2000}
              onChange={(e) => setDescription(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div>
            <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
              Ảnh hiện trường (tối đa {MAX_PHOTOS})
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void addFiles(e.target.files);
              }}
            />
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                disabled={loading}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-white/[0.15] dark:text-slate-300"
              >
                + Chọn hoặc chụp ảnh
              </button>
            )}
            {photos.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.previewUrl || `${photo.name}-${idx}`}
                    className="group relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs dark:border-white/[0.1] dark:bg-slate-800"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={photo.name}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => removePhoto(idx)}
                      aria-label="Bỏ ảnh này"
                      className="absolute top-1 right-1 grid h-7 w-7 place-items-center rounded-full bg-slate-900/80 text-xs font-bold text-white hover:bg-red-600"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/[0.12] dark:text-slate-300"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={loading || assets.length === 0}
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition-all hover:bg-red-700 active:scale-95 disabled:opacity-50"
            >
              {loading ? 'Đang gửi…' : 'Gửi báo cáo sự cố'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
