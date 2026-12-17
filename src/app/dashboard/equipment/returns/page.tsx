'use client';

import toast from 'react-hot-toast';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Accessory, photoSrc, uploadAssetPhoto } from '@/lib/equipment/api';
import {
  BorrowRequest,
  createReturn,
  fetchPendingReturns,
  fetchRequest,
  fetchRequests,
} from '@/lib/equipment/request-api';
import {
  buildReturnUnitNote,
  formatReturnCandidateLabel,
  handoverAccessorySummary,
  pickNextReturnCandidate,
  returnOutcome,
} from '@/lib/equipment/return-outcome';
import { conditionOptionsFor } from '@/lib/equipment/status-label';
import { StatusPill } from '@/components/equipment/StatusPill';
import { ConditionDot } from '@/components/equipment/ConditionDot';
import { StepBar } from '@/components/equipment/StepBar';
import { RequireCatalogManager } from '@/components/equipment/RequireCatalogManager';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { returnLinkProblem } from '@/lib/equipment/request-status';
import { matchesFoldedSearch } from '@/lib/utils/fold-vietnamese';
import { compressImage } from '@/lib/equipment/image-compressor';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';
import type { PhotoItem } from '@/lib/equipment/photo-item';
import { ConfirmModal } from '@/components/ui/ConfirmModal';

const cardClass =
  'rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]';
const keyClass = 'text-[11px] uppercase tracking-wide text-slate-400';
const inputClass =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white';

interface ReturnForm {
  assetId: string;
  code: string;
  modelName: string;
  selected: boolean;
  conditionBefore: string;
  conditionAfter: string;
  conditionPercent: number;
  conditionPercentTouched: boolean;
  note: string;
  photos: PhotoItem[];
  accessories: Accessory[];
  present: boolean[];
  missingAtHandover: boolean[];
  handoverPhotoCount: number;
  handoverPhotoUrls: string[];
  /** Trạng thái hiện tại của máy — LOST nghĩa là đã có người báo mất. */
  assetStatus: string;
  /** Kho chốt mất máy: máy không về, đóng dòng không cần ảnh. */
  lost: boolean;
}

/** Người dùng đã nhập gì ở phiếu đang mở chưa — đổi phiếu thì phải hỏi lại. */
function hasUnsavedInput(rows: ReturnForm[], commonPhotoCount: number): boolean {
  if (commonPhotoCount > 0) return true;
  return rows.some(
    (r) =>
      r.lost ||
      r.note.trim() !== '' ||
      r.photos.length > 0 ||
      r.conditionPercentTouched ||
      r.conditionAfter !== r.conditionBefore ||
      r.present.some((present, j) => present === r.missingAtHandover[j]),
  );
}

function sortReturnCandidates(all: BorrowRequest[]): BorrowRequest[] {
  return [
    ...all.filter((r) => r.status === 'ON_LOAN'),
    ...all.filter((r) => r.status === 'PARTIALLY_RETURNED'),
  ];
}

function ReturnsPageInner() {
  const searchParams = useSearchParams();
  const wantedRequestId = searchParams?.get('request') ?? '';

  const [candidates, setCandidates] = useState<BorrowRequest[]>([]);
  const [request, setRequest] = useState<BorrowRequest | null>(null);
  const [rows, setRows] = useState<ReturnForm[]>([]);
  const [commonPhotos, setCommonPhotos] = useState<PhotoItem[]>([]);
  const commonFileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const loadSeq = useRef(0);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [zoomedPhotoUrl, setZoomedPhotoUrl] = useState<string | null>(null);
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null);
  const [candidateQuery, setCandidateQuery] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useEquipmentModal({
    open: Boolean(zoomedPhotoUrl),
    busy: false,
    allowBackdropClose: true,
    onClose: () => setZoomedPhotoUrl(null),
  });

  const revokePhotoItems = (items: PhotoItem[]) => {
    items.forEach((p) => {
      if (p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
    });
  };

  const rowsRef = useRef<ReturnForm[]>([]);
  rowsRef.current = rows;
  const commonPhotosRef = useRef<PhotoItem[]>([]);
  commonPhotosRef.current = commonPhotos;

  useEffect(
    () => () => {
      rowsRef.current.forEach((r) => revokePhotoItems(r.photos));
      revokePhotoItems(commonPhotosRef.current);
    },
    [],
  );

  const loadUnits = useCallback(async (id: string, options?: { preserveDone?: boolean }) => {
    const seq = ++loadSeq.current;
    setError('');
    if (!options?.preserveDone) setDone('');

    try {
      const data = await fetchPendingReturns(id);
      if (seq !== loadSeq.current) return;

      rowsRef.current.forEach((r) => revokePhotoItems(r.photos));
      revokePhotoItems(commonPhotosRef.current);

      setRequest(data.request);
      setCommonPhotos([]);
      setRows(
        data.units.map((u) => {
          const accessories = u.asset.model.accessories ?? [];
          const handedOver = new Map((u.accessories ?? []).map((a) => [a.accessory_id, a.is_present]));
          const missingAtHandover = accessories.map((a) => handedOver.get(a.id) === false);
          const handoverUrls = (u.handover_photo_urls ?? []).filter(Boolean);

          return {
            assetId: u.asset_id,
            code: u.asset.asset_code,
            modelName: u.asset.model.name,
            selected: true,
            conditionBefore: u.condition,
            conditionAfter: u.condition,
            conditionPercent: 0,
            conditionPercentTouched: false,
            note: '',
            photos: [],
            accessories,
            missingAtHandover,
            present: missingAtHandover.map((missing) => !missing),
            handoverPhotoCount: Math.max(u.photos.length, handoverUrls.length),
            handoverPhotoUrls: handoverUrls,
            assetStatus: u.asset.status,
            lost: false,
          };
        }),
      );
    } catch (e: unknown) {
      if (seq !== loadSeq.current) return;
      setError(apiErrorMessage(e, 'Không đọc được chi tiết thiết bị chờ nhận trả.'));
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchRequests('ON_LOAN,PARTIALLY_RETURNED')
      .then(async (all) => {
        const list = sortReturnCandidates(all);
        setCandidates(list);
        const target = (wantedRequestId && list.find((r) => r.id === wantedRequestId)) || list[0];
        if (target) await loadUnits(target.id);
        if (wantedRequestId && target?.id !== wantedRequestId) {
          // Nói rõ phiếu nào và vì sao không mở được, thay vì một câu chung cho mọi trường hợp.
          const wanted = await fetchRequest(wantedRequestId).catch(() => null);
          const reason = returnLinkProblem(wanted);
          setError(target ? `${reason} Đang mở phiếu ${target.request_code}.` : reason);
        }
      })
      .catch((e: unknown) => setError(apiErrorMessage(e, 'Không đọc được phiếu đang mượn.')))
      .finally(() => setLoading(false));
  }, [loadUnits, wantedRequestId]);

  const patch = (index: number, next: Partial<ReturnForm>) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...next } : r)));

  const toggleAccessory = (index: number, position: number) =>
    setRows((prev) =>
      prev.map((r, i) =>
        i === index
          ? { ...r, present: r.present.map((v, j) => (j === position ? !v : v)) }
          : r,
      ),
    );

  const onPickUnitPhotos = async (index: number, files: FileList | null) => {
    if (!files?.length) return;
    const picked = Array.from(files);
    setError('');

    const newItems: PhotoItem[] = [];
    for (const raw of picked) {
      try {
        const compressed = await compressImage(raw);
        newItems.push({
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
          name: compressed.name,
        });
      } catch (err: unknown) {
        toast.error(`${raw.name}: ${apiErrorMessage(err, 'Ảnh nhận trả không hợp lệ.')}`, { duration: 6000 });
      }
    }
    if (newItems.length > 0) {
      setRows((prev) =>
        prev.map((r, i) =>
          i === index
            ? {
                ...r,
                photos: [...(r.photos || []), ...newItems],
              }
            : r,
        ),
      );
    }
  };

  const removeUnitPhoto = (unitIndex: number, photoIndex: number) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== unitIndex) return r;
        const target = r.photos?.[photoIndex];
        if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
        const nextPhotos = (r.photos || []).filter((_, idx) => idx !== photoIndex);
        return {
          ...r,
          photos: nextPhotos,
        };
      }),
    );
  };

  const onPickCommonPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = Array.from(files);
    if (commonFileInputRef.current) commonFileInputRef.current.value = '';
    setError('');

    const newItems: PhotoItem[] = [];
    for (const raw of picked) {
      try {
        const compressed = await compressImage(raw);
        newItems.push({
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
          name: compressed.name,
        });
      } catch (err: unknown) {
        toast.error(`${raw.name}: ${apiErrorMessage(err, 'Ảnh nhận trả không hợp lệ.')}`, { duration: 6000 });
      }
    }
    if (newItems.length > 0) {
      setCommonPhotos((prev) => [...prev, ...newItems]);
    }
  };

  const removeCommonPhoto = (index: number) => {
    setCommonPhotos((prev) => {
      const target = prev[index];
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const accessoryNames = Object.fromEntries(
    rows.map((r) => [r.code, r.accessories.map((a) => a.name)]),
  );
  const outcome = returnOutcome(
    rows.map((r) => ({
      code: r.code,
      selected: r.selected,
      conditionBefore: r.conditionBefore,
      conditionAfter: r.conditionAfter,
      photoCount: r.photos && r.photos.length > 0 ? r.photos.length : commonPhotos.length,
      accessories: r.present,
      accessoryRequired: r.accessories.map((a) => a.is_required !== false),
      accessoryMissingAtHandover: r.missingAtHandover,
      lost: r.lost,
      assetStatus: r.assetStatus,
      overdue: Boolean(request && new Date(request.to_time) < new Date()),
    })),
    accessoryNames,
  );
  const previewByCode = Object.fromEntries(outcome.units.map((u) => [u.code, u]));

  const submit = async () => {
    if (!request || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError('');
    const finishedCode = request.request_code;
    const finishedId = request.id;
    try {
      const selectedRows = rows.filter((row) => row.selected);
      const photoIdsByRow: string[][] = [];

      for (const r of selectedRows) {
        if (r.lost) {
          photoIdsByRow.push([]);
          continue;
        }
        const photosToUpload = r.photos && r.photos.length > 0 ? r.photos : commonPhotos;
        const uploadedIds: string[] = [];

        for (const item of photosToUpload) {
          const cachedId = item.uploadedIdsByAsset?.[r.code] ?? item.uploadedId;
          if (cachedId) {
            uploadedIds.push(cachedId);
            continue;
          }
          if (!item.file) continue;

          try {
            const saved = await uploadAssetPhoto(
              r.code,
              item.file,
              `Ảnh nhận trả phiếu ${request.request_code}`,
              'RETURN',
            );
            item.uploadedIdsByAsset = { ...(item.uploadedIdsByAsset || {}), [r.code]: saved.id };
            uploadedIds.push(saved.id);
          } catch (uploadError: unknown) {
            setError(`Máy ${r.code}: ${apiErrorMessage(uploadError, 'Không tải được ảnh khi trả.')}`);
            return;
          }
        }

        if (uploadedIds.length === 0) {
          setError(
            `Máy ${r.code} chưa có ảnh khi trả nào được lưu. Chụp hoặc chọn ảnh rồi thử lại.`,
          );
          return;
        }
        photoIdsByRow.push(uploadedIds);
      }

      const willClose = outcome.requestStatus === 'CLOSED';

      const result = await createReturn(finishedId, {
        units: selectedRows.map((r, index) =>
          r.lost
            ? { assetId: r.assetId, condition: r.conditionBefore, photoKeys: [], lost: true, note: r.note.trim() || undefined }
            : {
                assetId: r.assetId,
                condition: r.conditionAfter,
                photoKeys: photoIdsByRow[index],
                accessories: r.accessories.map((a, j) => ({
                  accessoryId: a.id,
                  isPresent: r.present[j],
                })),
                note: buildReturnUnitNote(r.note, r.conditionPercent, r.conditionPercentTouched),
              },
        ),
      });

      const incidents = result.lines.reduce((sum, l) => sum + l.incidents.length, 0);
      const summaryMsg =
        `Đã nhận lại ${result.lines.length} máy của phiếu ${finishedCode}` +
        (incidents > 0 ? `, kèm ${incidents} bản ghi sự cố.` : '.');

      const previousOrder = candidates.map((c) => c.id);
      const latestAll = await fetchRequests('ON_LOAN,PARTIALLY_RETURNED').catch(() => []);
      const nextList = sortReturnCandidates(latestAll);
      setCandidates(nextList);

      const nextTarget = pickNextReturnCandidate(nextList, finishedId, willClose, previousOrder);
      if (nextTarget) {
        await loadUnits(nextTarget.id, { preserveDone: true });
      } else {
        rowsRef.current.forEach((r) => revokePhotoItems(r.photos));
        revokePhotoItems(commonPhotosRef.current);
        setRequest(null);
        setRows([]);
        setCommonPhotos([]);
      }
      setCandidateQuery('');
      setDone(summaryMsg);
    } catch (e: unknown) {
      const conflict = (e as { response?: { status?: number } })?.response?.status === 409;
      if (!conflict) {
        setError(apiErrorMessage(e, 'Không ghi được biên bản trả.'));
        return;
      }
      // Thua đua: người khác vừa ghi nhận trả phiếu này. Tải lại để không bấm tiếp trên phiếu đã đóng.
      const latest = sortReturnCandidates(await fetchRequests('ON_LOAN,PARTIALLY_RETURNED').catch(() => []));
      setCandidates(latest);
      const stillOpen = latest.find((c) => c.id === finishedId);
      if (stillOpen) {
        await loadUnits(stillOpen.id);
      } else if (latest[0]) {
        await loadUnits(latest[0].id);
      } else {
        rowsRef.current.forEach((r) => revokePhotoItems(r.photos));
        revokePhotoItems(commonPhotosRef.current);
        setRequest(null);
        setRows([]);
        setCommonPhotos([]);
      }
      setError(
        `Người khác vừa ghi nhận trả phiếu ${finishedCode} nên lượt này không được lưu. ` +
          (stillOpen
            ? 'Đã tải lại các máy còn chờ trả của phiếu.'
            : 'Phiếu đã đóng, màn hình đã chuyển sang phiếu khác.'),
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <header className="mb-5">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Bước 3: Nhận trả & Kiểm tra thiết bị
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
          Đối chiếu tình trạng và ảnh lúc giao với lúc nhận lại, kiểm tra phụ kiện và kết luận nhập kho.
        </p>
      </header>

      <StepBar current="returns" />

      {done && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
          <span>✅ {done}</span>
          <button
            type="button"
            onClick={() => setDone('')}
            aria-label="Đóng thông báo"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-slate-500">Đang tải…</p>
      ) : candidates.length === 0 ? (
        <div className={cn(cardClass, 'p-8 text-center text-slate-500')}>
          <p>Chưa có phiếu nào đang mượn chờ nhận trả.</p>
          {error && <p className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-400">{error}</p>}
        </div>
      ) : (
        <>
          <div className="mb-4">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Phiếu đang mượn ({candidates.length}):
              </span>
              {candidates.length > 6 && (
                <input
                  type="search"
                  value={candidateQuery}
                  onChange={(e) => setCandidateQuery(e.target.value)}
                  placeholder="Tìm mã phiếu, người mượn, dự án…"
                  className={cn(inputClass, 'min-h-[40px] w-full sm:w-72 text-xs')}
                />
              )}
            </div>
            <div className="flex max-h-48 flex-wrap items-center gap-2 overflow-y-auto sm:max-h-none">
              {candidates
                .filter((r) => matchesFoldedSearch(candidateQuery, [formatReturnCandidateLabel(r)]))
                .map((r) => {
                  const overdue = new Date(r.to_time) < new Date();
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        if (r.id === request?.id) return;
                        if (hasUnsavedInput(rows, commonPhotos.length)) setPendingSwitchId(r.id);
                        else void loadUnits(r.id);
                      }}
                      className={cn(
                        'min-h-[40px] rounded-xl border px-3 py-1.5 text-left text-xs font-bold transition-all',
                        r.id === request?.id
                          ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-xs dark:bg-blue-500/10 dark:text-blue-300'
                          : overdue
                            ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.12] dark:bg-transparent dark:text-slate-300',
                      )}
                    >
                      {overdue && '⏰ '}
                      {formatReturnCandidateLabel(r)}
                    </button>
                  );
                })}
            </div>
          </div>

          <section className={cardClass}>
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-5 dark:border-white/[0.06]">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {request?.request_code} · {request?.project}
                </h2>
                {request?.owner_name && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Người mượn: <strong className="text-blue-600 dark:text-blue-400">{request.owner_name}</strong>
                    {request.place ? ` · Địa điểm: ${request.place}` : ''}
                  </p>
                )}
              </div>
              <span className="flex-1" />
              {request && new Date(request.to_time) < new Date() && (
                <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  Quá hạn từ {new Date(request.to_time).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}
                </span>
              )}
            </div>

            {rows.length === 0 ? (
              <p className="p-8 text-center text-slate-500">
                Phiếu này đã nhận lại đủ máy, không còn gì chờ trả.
              </p>
            ) : (
              <div className="flex flex-col gap-4 p-5">
                {/* KHUNG CHỤP ẢNH CHUNG 1 LƯỢT CHO TOÀN BỘ MÁY NHẬN LẠI */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/60 p-4 dark:border-blue-500/30 dark:bg-blue-500/5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg">📸</span>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                        Chụp / Tải ảnh nhận máy 1 lượt (cho toàn bộ {rows.length} thiết bị)
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Chụp 1–2 ảnh toàn cảnh dàn máy nhận về từ máy tính hoặc điện thoại. Hệ thống sẽ tự động áp dụng bằng chứng cho tất cả các máy.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={commonFileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void onPickCommonPhotos(e.target.files);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => commonFileInputRef.current?.click()}
                      className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition-all cursor-pointer"
                    >
                      <span>📷</span>
                      {commonPhotos.length > 0 ? '+ Chọn thêm ảnh từ máy' : 'Chọn ảnh từ máy / Chụp ảnh'}
                    </button>
                  </div>
                </div>

                {commonPhotos.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-slate-50 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                        Đã chọn {commonPhotos.length} ảnh toàn cảnh khi trả:
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {commonPhotos.map((photo, idx) => (
                        <div
                          key={photo.previewUrl || idx}
                          className="group relative h-16 w-16 overflow-hidden rounded-xl border-2 border-blue-400 bg-white shadow-xs dark:border-blue-500"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.previewUrl}
                            alt={photo.name}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeCommonPhoto(idx)}
                            className="absolute top-0 right-0 grid h-10 w-10 place-items-start justify-items-end p-1 cursor-pointer"
                            aria-label="Xoá ảnh này"
                            title="Xoá ảnh này"
                          >
                            <span className="grid h-5 w-5 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow hover:bg-red-700">
                              ✕
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      ✓ Đã tự động áp dụng {commonPhotos.length} ảnh này làm bằng chứng nhận trả cho tất cả máy bên dưới!
                    </p>
                  </div>
                )}

                {rows.map((row, i) => {
                  const preview = previewByCode[row.code];
                  const afterOptions = conditionOptionsFor(row.conditionBefore);
                  return (
                    <div
                      key={row.assetId}
                      className={cn(
                        'overflow-hidden rounded-xl border border-slate-200 dark:border-white/[0.08]',
                        !row.selected && 'opacity-60',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 p-4 dark:border-white/[0.06] dark:bg-white/[0.03]">
                        <label className="flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-emerald-600"
                            checked={row.selected}
                            onChange={(e) => patch(i, { selected: e.target.checked })}
                          />
                          <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                            {row.code}
                          </span>
                        </label>
                        <span className="text-sm text-slate-600 dark:text-slate-300">
                          {row.modelName}
                        </span>
                        {row.assetStatus === 'LOST' && (
                          <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                            Đã báo mất
                          </span>
                        )}
                        <span className="flex-1" />
                        {row.selected && (
                          <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 dark:border-red-500/30 dark:text-red-300">
                            <input
                              type="checkbox"
                              className="h-4 w-4 accent-red-600"
                              checked={row.lost}
                              onChange={(e) => patch(i, { lost: e.target.checked })}
                            />
                            Chốt mất máy (máy không về)
                          </label>
                        )}
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-1 text-xs font-semibold',
                            row.selected
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300',
                          )}
                        >
                          {row.selected ? 'nhận lại hôm nay' : 'người mượn giữ tiếp'}
                        </span>
                      </div>

                      {row.selected && row.lost && (
                        <div className="p-4">
                          <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                            Máy <b>{row.code}</b> sẽ được ghi là <b>Mất</b>, dòng này đóng không cần ảnh và hệ thống mở
                            sự cố mất máy gắn với người mượn.
                          </p>
                          <label className="mt-3 block">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ghi chú (tuỳ chọn)</span>
                            <input
                              type="text"
                              maxLength={500}
                              className={cn(inputClass, 'mt-1.5 w-full text-xs')}
                              value={row.note}
                              onChange={(e) => patch(i, { note: e.target.value })}
                              placeholder="VD: Người mượn xác nhận làm rơi mất ở hiện trường"
                            />
                          </label>
                        </div>
                      )}

                      {row.selected && !row.lost && (
                        <div className="p-4">
                          {row.assetStatus === 'LOST' && (
                            <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                              Máy này đã bị báo mất. Nếu người mượn mang về được, nhận lại bình thường — máy sẽ đi Kiểm
                              tra sau trả. Nếu máy không về, tick &quot;Chốt mất máy&quot;.
                            </p>
                          )}
                          <div className="grid overflow-hidden rounded-lg border border-slate-200 md:grid-cols-2 dark:border-white/[0.08]">
                            <div className="border-b border-slate-200 bg-slate-50/60 p-4 md:border-b-0 md:border-r dark:border-white/[0.08] dark:bg-white/[0.02]">
                              <h3 className={cn(keyClass, 'mb-3')}>Lúc giao</h3>
                              <div className={keyClass}>Tình trạng</div>
                              <div className="mt-1 flex items-center gap-2">
                                <ConditionDot condition={row.conditionBefore} />
                                {row.conditionBefore === 'USED' && (
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    (Đã qua sử dụng)
                                  </span>
                                )}
                              </div>

                              <div className={cn(keyClass, 'mt-4')}>Ảnh khi giao</div>
                              <div className="mt-1 text-sm text-slate-900 dark:text-white">
                                {row.handoverPhotoCount} ảnh trong biên bản
                              </div>
                              {row.handoverPhotoUrls.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {row.handoverPhotoUrls.map((url, pIdx) => {
                                    const fullSrc = photoSrc(url);
                                    return (
                                      <button
                                        key={`${url}-${pIdx}`}
                                        type="button"
                                        onClick={() => setZoomedPhotoUrl(fullSrc)}
                                        title="Bấm để phóng to đối chiếu ảnh lúc bàn giao"
                                        className="group relative h-14 w-14 overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xs hover:ring-2 hover:ring-blue-500 dark:border-white/[0.12]"
                                      >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={fullSrc}
                                          alt={`Ảnh lúc giao ${row.code} #${pIdx + 1}`}
                                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                        />
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              <div className={cn(keyClass, 'mt-4')}>Phụ kiện khi giao</div>
                              <div className="mt-1 text-sm text-slate-900 dark:text-white">
                                {handoverAccessorySummary(row.missingAtHandover)}
                              </div>
                            </div>

                            <div className="p-4">
                              <h3 className={cn(keyClass, 'mb-3')}>Lúc nhận lại · hôm nay</h3>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div>
                                  <label className="block">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                      Tình trạng khi nhận lại{' '}
                                      <em className="not-italic text-red-600">*</em>
                                    </span>
                                    <select
                                      className={cn(inputClass, 'mt-2 w-full')}
                                      value={row.conditionAfter}
                                      onChange={(e) => patch(i, { conditionAfter: e.target.value })}
                                    >
                                      {afterOptions.map((o) => (
                                        <option key={o.value} value={o.value}>
                                          {o.label}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>

                                <div>
                                  <label className="block">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                      Tình trạng / Độ mới (%)
                                    </span>
                                    <div className="relative mt-2">
                                      <input
                                        type="number"
                                        min="1"
                                        max="100"
                                        className={cn(inputClass, 'w-full pr-8 font-mono font-semibold')}
                                        value={row.conditionPercent || ''}
                                        onChange={(e) =>
                                          patch(i, {
                                            conditionPercent: Number(e.target.value) || 0,
                                            conditionPercentTouched: true,
                                          })
                                        }
                                        placeholder="VD 90"
                                        title="Bỏ trống nếu không đánh giá độ mới"
                                      />
                                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                                        %
                                      </span>
                                    </div>
                                  </label>
                                </div>
                              </div>

                              <div className="mt-3">
                                <label className="block">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                    Ghi chú nhận trả (tùy chọn)
                                  </span>
                                  <input
                                    type="text"
                                    maxLength={500}
                                    className={cn(inputClass, 'mt-1.5 w-full text-xs')}
                                    value={row.note}
                                    onChange={(e) => patch(i, { note: e.target.value })}
                                    placeholder="VD: Trầy nhẹ nắp pin, lỏng ngàm, bụi kính lọc..."
                                  />
                                </label>
                              </div>

                              <div className="mt-4">
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                    Ảnh khi trả <em className="not-italic text-red-600">*</em>
                                  </span>
                                  <label className="flex min-h-[40px] cursor-pointer items-center rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-500/30 dark:text-blue-400">
                                    📷 Ảnh riêng máy này
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        const files = e.target.files;
                                        void onPickUnitPhotos(i, files);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                </div>

                                <div className="mt-2">
                                  {row.photos && row.photos.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                      {row.photos.map((photo, pIdx) => (
                                        <div
                                          key={photo.previewUrl || pIdx}
                                          className="group relative h-14 w-14 overflow-hidden rounded-lg border border-slate-300 shadow-xs"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={photo.previewUrl}
                                            alt={photo.name}
                                            className="h-full w-full object-cover"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => removeUnitPhoto(i, pIdx)}
                                            className="absolute top-0 right-0 grid h-10 w-10 place-items-start justify-items-end p-1 cursor-pointer"
                                            aria-label="Xoá ảnh này"
                                          >
                                            <span className="grid h-5 w-5 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow hover:bg-red-700">
                                              ✕
                                            </span>
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  ) : commonPhotos.length > 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                                      ✓ Đang dùng {commonPhotos.length} ảnh chung
                                    </span>
                                  ) : (
                                    <label className="flex w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 hover:border-blue-500 hover:text-blue-600 dark:border-white/[0.15] dark:text-slate-400">
                                      <span>Bấm để tải ảnh riêng từ máy (hoặc chụp ảnh chung ở trên)</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={(e) => {
                                          const files = e.target.files;
                                          void onPickUnitPhotos(i, files);
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          {row.accessories.length > 0 && (
                            <div className="mt-4">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                Đối chiếu phụ kiện
                              </span>
                              <span className="mt-0.5 block text-xs text-slate-400">
                                Bỏ tick món nào không thấy trả lại.
                              </span>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {row.accessories.map((a, j) => (
                                  <label
                                    key={a.id}
                                    className={cn(
                                      'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs',
                                      row.present[j]
                                        ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                                        : 'border-slate-300 bg-white text-slate-600 dark:border-white/[0.12] dark:bg-transparent dark:text-slate-300',
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      className="h-3.5 w-3.5 accent-emerald-600"
                                      checked={row.present[j]}
                                      onChange={() => toggleAccessory(i, j)}
                                    />
                                    {a.name}
                                    {row.missingAtHandover[j] && (
                                      <span className="text-[10px] font-normal text-amber-600">
                                        (thiếu từ lúc giao)
                                      </span>
                                    )}
                                    {a.is_required === false && (
                                      <span className="text-[10px] font-normal text-slate-400">
                                        (không bắt buộc)
                                      </span>
                                    )}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}

                          {preview && (
                            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-white/[0.08] dark:bg-white/[0.02]">
                              <span className={keyClass}>Dự kiến</span>
                              <span className="text-slate-500">máy sẽ chuyển sang</span>
                              <StatusPill status={preview.nextStatus} />
                              {preview.opensIncident && (
                                <span className="text-amber-700 dark:text-amber-300">
                                  · mở bản ghi sự cố gắn với người mượn
                                </span>
                              )}
                              {preview.missingAccessories.length > 0 && (
                                <span className="text-red-700 dark:text-red-300">
                                  · thiếu {preview.missingAccessories.join(', ')}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {rows.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-5 dark:border-white/[0.06]">
                <span className="text-sm">
                  {outcome.selectedCount === 0 ? (
                    <span className="text-slate-500">Chưa chọn máy nào để nhận lại</span>
                  ) : outcome.unitsMissingPhoto.length > 0 ? (
                    <span className="font-semibold text-red-600 dark:text-red-400">
                      {outcome.unitsMissingPhoto.join(', ')} chưa có ảnh khi trả
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      Nhận lại{' '}
                      <b className="text-slate-900 dark:text-white">
                        {outcome.selectedCount}/{rows.length}
                      </b>{' '}
                      máy · phiếu sẽ chuyển sang{' '}
                      <b className="text-slate-900 dark:text-white">
                        {outcome.requestStatus === 'CLOSED' ? 'Đã đóng' : 'Trả một phần'}
                      </b>
                    </span>
                  )}
                </span>
                <span className="flex-1" />
                <button
                  type="button"
                  disabled={!outcome.canConfirm || saving}
                  onClick={submit}
                  className="min-h-[40px] rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-white/[0.08]"
                >
                  {saving ? 'Đang ghi…' : 'Xác nhận đã nhận lại'}
                </button>
              </div>
            )}

            {error && (
              <p
                ref={errorRef}
                role="alert"
                className="border-t border-slate-100 p-5 text-sm font-semibold text-red-600 dark:border-white/[0.06] dark:text-red-400"
              >
                {error}
              </p>
            )}
          </section>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingSwitchId)}
        onClose={() => setPendingSwitchId(null)}
        onConfirm={() => {
          const id = pendingSwitchId;
          setPendingSwitchId(null);
          if (id) void loadUnits(id);
        }}
        title="Bỏ dữ liệu đang nhập?"
        description={`Phiếu ${request?.request_code ?? ''} còn ảnh, ghi chú hoặc lựa chọn chưa lưu. Chuyển phiếu khác thì các dữ liệu này mất.`}
        confirmText="Chuyển phiếu"
        cancelText="Ở lại"
        variant="danger"
      />

      {zoomedPhotoUrl && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
          onClick={() => setZoomedPhotoUrl(null)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomedPhotoUrl(null)}
              aria-label="Đóng ảnh phóng to"
              className="absolute -top-3 -right-3 grid h-8 w-8 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white shadow-lg hover:bg-red-600"
            >
              ✕
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedPhotoUrl}
              alt="Ảnh bàn giao đối chiếu"
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReturnsPage() {
  return (
    <RequireCatalogManager>
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Đang tải…</div>}>
        <ReturnsPageInner />
      </Suspense>
    </RequireCatalogManager>
  );
}
