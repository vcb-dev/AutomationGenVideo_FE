'use client';

import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Asset, AvailabilityResponse, BorrowPurpose } from '@/lib/equipment/api';
import { BorrowFormContext } from '@/lib/equipment/borrow-form-context';
import { groupModels } from '@/lib/equipment/group-models';
import { noModelLeft, selectableModels } from '@/lib/equipment/selectable-models';
import { availabilityLabel } from '@/lib/equipment/availability-label';
import { allLinesHaveEnough, duplicateRequestCode, rangeProblem } from '@/lib/equipment/submit-readiness';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { DateTimePicker } from '@/components/ui/DateTimePicker';
import FilterSelect from '@/app/dashboard/externalChannels/components/FilterSelect';
import dynamic from 'next/dynamic';
import { isMobileBrowser } from '@/lib/equipment/mobile-borrow-helpers';
import { compressImage } from '@/lib/equipment/image-compressor';
import { isQrUnauthorizedError } from '@/lib/equipment/qr-ticket';
import {
  QR_SESSION_EXPIRED_MESSAGE,
  clearQrBorrowDraft,
  loadQrBorrowDraft,
  saveQrBorrowDraft,
} from '@/lib/equipment/qr-draft';
import { BorrowRequest, fetchRequest } from '@/lib/equipment/request-api';
import { buildClonedRequestDraft, buildQuickShiftPresets } from '@/lib/equipment/quick-borrow';
import { useAuthStore } from '@/store/auth-store';
import { useMemsLimits } from '@/lib/equipment/use-mems-limits';
import { newClientRequestId } from '@/lib/equipment/client-request-id';

const MobileBorrowQRModal = dynamic(() =>
  import('@/components/equipment/MobileBorrowQRModal').then((m) => m.MobileBorrowQRModal),
);

const PURPOSE_OPTIONS: { value: BorrowPurpose; label: string; hint: string }[] = [
  {
    value: 'WORK',
    label: 'Việc của công ty',
    hint: 'Một chữ ký của leader là đủ.',
  },
  {
    value: 'PERSONAL',
    label: 'Việc riêng của tôi',
    hint: 'Cần hai chữ ký: leader rồi admin, dù mượn ngắn và dù máy rẻ.',
  },
];

interface Line {
  uid: string;
  modelId: string;
  quantity: number;
  /** Chữ đang gõ dở ở ô số lượng (cho phép xoá trống); undefined khi đã là số hợp lệ. */
  quantityText?: string;
  note?: string;
  availability: AvailabilityResponse | null;
  checking: boolean;
}

const TONE_CLASS: Record<string, string> = {
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  tight: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
  none: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
};

const fmtNoSeconds = (value: string) =>
  new Date(value).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white';

const labelClass = 'text-sm font-semibold text-slate-900 dark:text-white';
const hintClass = 'mt-1 block text-xs text-slate-400';

interface RequestPhotoItem {
  file: File;
  previewUrl: string;
  name: string;
  uploadedId?: string;
}

function NewRequestPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const { api, requester, onCreated, sessionExpired, onSessionRejected } =
    useContext(BorrowFormContext);
  const ticketMode = !!onCreated;
  const fromQr = ticketMode || searchParams?.get('from_qr') === '1';
  const cloneId = !ticketMode ? searchParams?.get('clone') ?? '' : '';
  const creator =
    requester ?? (user ? { fullName: user.full_name, email: user.email, team: user.team } : null);

  const lineUidCounter = useRef(1);
  const makeLine = useCallback(
    (over: Partial<Omit<Line, 'uid'>> = {}): Line => ({
      uid: `line-${lineUidCounter.current++}`,
      modelId: '',
      quantity: 1,
      availability: null,
      checking: false,
      ...over,
    }),
    [],
  );

  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [project, setProject] = useState('');
  const [place, setPlace] = useState('');
  const [purpose, setPurpose] = useState<BorrowPurpose>('WORK');
  const [fromTime, setFromTime] = useState('');
  const [toTime, setToTime] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<RequestPhotoItem[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [infoBanner, setInfoBanner] = useState<{
    tone: 'info' | 'warn';
    text: string;
    draft?: boolean;
  } | null>(null);

  const [lines, setLines] = useState<Line[]>(() => [
    { uid: 'line-0', modelId: '', quantity: 1, availability: null, checking: false },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');
  // Mã phiếu đã tạo từ lần gửi trước với nội dung khác (BE trả 409): cho gửi thành phiếu mới mà giữ form.
  const [duplicateCode, setDuplicateCode] = useState<string | null>(null);
  const availabilitySeq = useRef<Record<string, number>>({});
  // Một khoá cho mỗi lần điền form: gửi lại sau lỗi mạng/hết giờ thì BE trả đúng phiếu đã tạo.
  const clientRequestIdRef = useRef(newClientRequestId());
  const limits = useMemsLimits(api.fetchLimits);
  const [nowTick, setNowTick] = useState(() => new Date());

  // Dữ liệu nguồn khi bấm "Mượn lại"
  const [cloneSource, setCloneSource] = useState<BorrowRequest | null>(null);
  const cloneAppliedRef = useRef<string | null>(null);
  const qrDraftHydratedRef = useRef(false);
  const draftOwnerKey = requester?.email || 'qr';

  const photosRef = useRef<RequestPhotoItem[]>([]);
  photosRef.current = photos;
  useEffect(
    () => () => {
      photosRef.current.forEach((p) => {
        if (p.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(p.previewUrl);
      });
    },
    [],
  );

  useEffect(() => {
    setIsMobile(
      Boolean(fromQr || (typeof navigator !== 'undefined' && isMobileBrowser(navigator.userAgent))),
    );
  }, [fromQr]);

  // Khôi phục bản nháp tự động khi mở lại luồng QR trên điện thoại
  useEffect(() => {
    if (!ticketMode || qrDraftHydratedRef.current) return;
    qrDraftHydratedRef.current = true;
    const draft = loadQrBorrowDraft(draftOwnerKey);
    if (!draft) return;

    setProject(draft.project);
    setPlace(draft.place);
    setPurpose(draft.purpose);
    setFromTime(draft.fromTime);
    setToTime(draft.toTime);
    setNote(draft.note);
    // Dùng lại khoá của lần gửi dở: tải lại trang sau báo hết giờ mà sinh khoá mới là ra phiếu trùng.
    if (draft.clientRequestId) clientRequestIdRef.current = draft.clientRequestId;
    if (draft.lines.length > 0) {
      setLines(
        draft.lines.map((l) =>
          makeLine({ modelId: l.modelId, quantity: l.quantity, note: l.note }),
        ),
      );
    }
    setInfoBanner({
      tone: 'info',
      draft: true,
      text: `Đã khôi phục phiếu bạn đang nhập dở (lưu lúc ${new Date(draft.savedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}).`,
    });
  }, [ticketMode, makeLine, draftOwnerKey]);

  // Điện thoại dùng chung: người mượn tự xoá nháp của mình (hoặc của người trước) khỏi máy.
  const discardQrDraft = () => {
    clearQrBorrowDraft(draftOwnerKey);
    clientRequestIdRef.current = newClientRequestId();
    setProject('');
    setPlace('');
    setPurpose('WORK');
    setFromTime('');
    setToTime('');
    setNote('');
    setLines([makeLine()]);
    setInfoBanner(null);
  };

  // Tự động lưu nháp trong chế độ QR
  useEffect(() => {
    if (!ticketMode || !qrDraftHydratedRef.current) return;
    saveQrBorrowDraft(
      {
        project,
        place,
        purpose,
        fromTime,
        toTime,
        note,
        lines: lines.map((l) => ({ modelId: l.modelId, quantity: l.quantity, note: l.note })),
        clientRequestId: clientRequestIdRef.current,
      },
      draftOwnerKey,
    );
  }, [ticketMode, project, place, purpose, fromTime, toTime, note, lines, draftOwnerKey]);

  const onPickPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const remainingSlots = Math.max(0, 5 - photos.length);
    const picked = Array.from(files).slice(0, remainingSlots);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    setPhotoError('');

    const newItems: RequestPhotoItem[] = [];
    const failures: string[] = [];
    for (const raw of picked) {
      try {
        const compressed = await compressImage(raw);
        newItems.push({
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
          name: compressed.name,
        });
      } catch (err: unknown) {
        failures.push(`${raw.name}: ${apiErrorMessage(err, 'Ảnh đính kèm không hợp lệ.')}`);
      }
    }
    setPhotoError(failures.join('\n'));
    if (newItems.length > 0) {
      setPhotos((prev) => [...prev, ...newItems].slice(0, 5));
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => {
      const target = prev[index];
      if (target?.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  useEffect(() => {
    api
      .fetchAssets()
      .then((rows) => {
        setAssets(rows);
        setAssetsLoaded(true);
      })
      .catch((e: unknown) => {
        if (ticketMode && isQrUnauthorizedError(e)) {
          setError(QR_SESSION_EXPIRED_MESSAGE);
          onSessionRejected?.();
          return;
        }
        setError(apiErrorMessage(e, 'Không đọc được danh sách thiết bị.'));
      });
  }, [api, ticketMode]);

  // Tải thông tin phiếu gốc khi có ?clone=<requestId>
  useEffect(() => {
    if (!cloneId || ticketMode) return;
    let cancelled = false;
    fetchRequest(cloneId)
      .then((detail) => {
        if (!cancelled) setCloneSource(detail);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          const status = (e as { response?: { status?: number } })?.response?.status;
          setInfoBanner({
            tone: 'warn',
            text:
              status === 403
                ? 'Chỉ mượn lại được phiếu của chính bạn. Hãy điền phiếu mới bên dưới.'
                : status === 400 || status === 404
                  ? 'Đường dẫn "Mượn lại" không còn đúng (phiếu không tồn tại). Hãy điền phiếu mới bên dưới.'
                  : apiErrorMessage(e, 'Không đọc được phiếu gốc để sao chép.'),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cloneId, ticketMode]);

  const models = useMemo(() => groupModels(assets), [assets]);

  // Áp dụng dữ liệu sao chép ngay khi cả phiếu gốc lẫn danh sách model kho đã sẵn sàng
  useEffect(() => {
    if (!cloneSource || !assetsLoaded) return;
    if (cloneAppliedRef.current === cloneSource.id) return;
    cloneAppliedRef.current = cloneSource.id;

    const cloned = buildClonedRequestDraft(cloneSource, models);
    setProject(cloned.project);
    setPlace(cloned.place);
    setPurpose(cloned.purpose);
    setNote(cloned.note);
    setLines(
      cloned.lines.length > 0
        ? cloned.lines.map((l) =>
            makeLine({ modelId: l.modelId, quantity: l.quantity, note: l.note }),
          )
        : [makeLine()],
    );
    setInfoBanner({
      tone: cloned.hasSkippedModels ? 'warn' : 'info',
      text: cloned.notice,
    });
  }, [cloneSource, assetsLoaded, models, makeLine]);

  // Chip ca tính lại mỗi phút để không mời chọn khung giờ đã qua khi để trang mở lâu.
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const quickShiftPresets = useMemo(() => buildQuickShiftPresets(nowTick), [nowTick]);
  const timeProblem = rangeProblem(fromTime, toTime, nowTick, limits?.maxBorrowDays);
  const rangeValid = !!fromTime && !!toTime && !timeProblem;

  const refreshLine = useCallback(
    async (uid: string, modelId: string, quantity: number) => {
      if (!modelId || !rangeValid) {
        setLines((prev) =>
          prev.map((l) => (l.uid === uid ? { ...l, availability: null, checking: false } : l)),
        );
        return;
      }
      const seq = (availabilitySeq.current[uid] ?? 0) + 1;
      availabilitySeq.current[uid] = seq;
      setLines((prev) => prev.map((l) => (l.uid === uid ? { ...l, checking: true } : l)));
      try {
        const availability = await api.checkAvailability({
          modelId,
          fromTime: new Date(fromTime).toISOString(),
          toTime: new Date(toTime).toISOString(),
          quantity,
        });
        if (availabilitySeq.current[uid] !== seq) return;
        setLines((prev) =>
          prev.map((l) => (l.uid === uid ? { ...l, availability, checking: false } : l)),
        );
      } catch (err: unknown) {
        if (availabilitySeq.current[uid] !== seq) return;
        if (ticketMode && isQrUnauthorizedError(err)) {
          setError(QR_SESSION_EXPIRED_MESSAGE);
          onSessionRejected?.();
        }
        setLines((prev) =>
          prev.map((l) => (l.uid === uid ? { ...l, availability: null, checking: false } : l)),
        );
      }
    },
    [fromTime, toTime, rangeValid, api, ticketMode],
  );

  // Đổi khoảng thời gian hoặc danh sách model sao chép là tự động kiểm tra khả dụng ngay
  useEffect(() => {
    lines.forEach((l) => {
      void refreshLine(l.uid, l.modelId, l.quantity);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshLine]);

  const setLine = (uid: string, patch: Partial<Omit<Line, 'uid'>>) => {
    const current = lines.find((l) => l.uid === uid);
    if (!current) return;
    const next = { ...current, ...patch };
    setLines((prev) => prev.map((l) => (l.uid === uid ? next : l)));
    if ('modelId' in patch || 'quantity' in patch) {
      void refreshLine(uid, next.modelId, next.quantity);
    }
  };

  const addLine = () => setLines((prev) => [...prev, makeLine()]);

  const removeLine = (uid: string) => {
    delete availabilitySeq.current[uid];
    setLines((prev) => (prev.length === 1 ? prev : prev.filter((l) => l.uid !== uid)));
  };

  const applyShiftPreset = (presetFrom: string, presetTo: string) => {
    setError('');
    setFromTime(presetFrom);
    setToTime(presetTo);
  };

  const filledLines = lines.filter((l) => l.modelId);
  const totalUnits = filledLines.reduce((sum, l) => sum + l.quantity, 0);
  const quantityDraftInvalid = lines.some((l) => l.quantityText !== undefined);
  const lineModelIds = lines.map((l) => l.modelId);
  const addLineDisabled = noModelLeft(models, lineModelIds);
  const shortLines = filledLines.filter((l) => l.availability && !l.availability.enough);
  const canSubmit =
    !!project.trim() &&
    !!place.trim() &&
    rangeValid &&
    allLinesHaveEnough(lines) &&
    lines.every((l) => l.quantityText === undefined) &&
    !submitting &&
    !sessionExpired;

  const onSubmit = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError('');
    setPhotoError('');
    setDuplicateCode(null);
    setSubmitting(true);
    try {
      const photoIds: string[] = [];
      for (const p of photos) {
        if (p.uploadedId) {
          photoIds.push(p.uploadedId);
          continue;
        }
        const saved = await api.uploadRequestPhoto(p.file);
        p.uploadedId = saved.id;
        photoIds.push(saved.id);
      }

      const created = await api.createBorrowRequest({
        project: project.trim(),
        place: place.trim(),
        purpose,
        fromTime: new Date(fromTime).toISOString(),
        toTime: new Date(toTime).toISOString(),
        lines: filledLines.map((l) => ({
          modelId: l.modelId,
          quantity: l.quantity,
          ...(l.note?.trim() ? { note: l.note.trim() } : {}),
        })),
        note: note.trim() || undefined,
        photoIds: photoIds.length > 0 ? photoIds : undefined,
        clientRequestId: clientRequestIdRef.current,
      });
      clientRequestIdRef.current = newClientRequestId();

      if (ticketMode) {
        clearQrBorrowDraft(draftOwnerKey);
      }
      if (onCreated) onCreated(created.request_code);
      else router.push(`/dashboard/equipment/borrow-history?created=${created.request_code}`);
    } catch (e: unknown) {
      if (ticketMode && isQrUnauthorizedError(e)) {
        setError(QR_SESSION_EXPIRED_MESSAGE);
        onSessionRejected?.();
      } else {
        const status = (e as { response?: { status?: number } })?.response?.status;
        const timedOut = (e as { code?: string })?.code === 'ECONNABORTED';
        setDuplicateCode(status === 409 ? duplicateRequestCode(apiErrorMessage(e, '')) : null);
        setError(
          timedOut
            ? 'Máy chủ phản hồi chậm, chưa biết phiếu đã tạo chưa. Giữ nguyên form và bấm Gửi lại — nếu phiếu đã tạo, hệ thống trả lại đúng phiếu đó chứ không tạo phiếu thứ hai.'
            : apiErrorMessage(e, 'Gửi phiếu không thành công.'),
        );
        // Hết máy, hết giờ hay mất mạng đều có thể đã đổi số máy trống: kiểm lại để nhãn và nút Gửi đúng với kho.
        if (timedOut || status === 409 || !status) {
          lines.forEach((l) => void refreshLine(l.uid, l.modelId, l.quantity));
        }
      }
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const submitAsNewRequest = () => {
    clientRequestIdRef.current = newClientRequestId();
    setDuplicateCode(null);
    void onSubmit();
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div>
        <header className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Tạo phiếu mượn</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
              Khai mục đích và khoảng thời gian trước, chọn thiết bị sau. Số khả dụng được tính lại
              mỗi khi bạn đổi thời điểm nhận hoặc trả.
            </p>
          </div>
          {!ticketMode && (
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="hidden sm:flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-blue-200 bg-blue-50/90 px-3.5 py-2 text-xs font-bold text-blue-700 shadow-2xs hover:bg-blue-100 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300 transition-all"
            >
              <span>📱</span> Mở trên điện thoại để chụp ảnh
            </button>
          )}
        </header>

        {fromQr && (
          <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/95 p-3.5 text-xs text-blue-900 shadow-2xs dark:border-blue-500/30 dark:bg-blue-950/20 dark:text-blue-300 flex items-center gap-2.5">
            <span className="text-2xl">📱</span>
            <div>
              <strong className="block font-bold">Chế độ tạo phiếu mượn trên điện thoại</strong>
              <span>
                Bạn có thể bấm nút <b>&quot;📷 Chụp ảnh bằng Camera&quot;</b> ở phần đính kèm ảnh bên dưới để chụp trực tiếp thiết bị và phụ kiện tại chỗ!
              </span>
            </div>
          </div>
        )}

        {infoBanner && (
          <div
            className={`mb-4 flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs shadow-2xs ${
              infoBanner.tone === 'warn'
                ? 'border-amber-200 bg-amber-50/95 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/20 dark:text-amber-200'
                : 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/20 dark:text-emerald-200'
            }`}
          >
            <span>
              {infoBanner.tone === 'warn' ? '⚠️ ' : '🔁 '}
              {infoBanner.text}
              {infoBanner.draft && (
                <button
                  type="button"
                  onClick={discardQrDraft}
                  className="ml-2 min-h-[40px] rounded-lg border border-current px-2 font-semibold underline-offset-2 hover:underline"
                >
                  Xoá nháp, nhập lại từ đầu
                </button>
              )}
            </span>
            <button
              type="button"
              onClick={() => setInfoBanner(null)}
              aria-label="Đóng thông báo"
              className="grid h-10 w-10 shrink-0 place-items-center rounded opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        )}

        {creator?.fullName && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/90 px-3.5 py-2 text-xs text-slate-700 border border-slate-200 dark:bg-white/[0.04] dark:border-white/[0.08] dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span>👤</span>
              <span>
                Người tạo phiếu: <strong className="text-slate-900 dark:text-white">{creator.fullName}</strong>
                {creator.email ? ` (${creator.email})` : ''}
              </span>
            </div>
            <span className="text-slate-500 font-medium">
              {creator.team || 'Thành viên VCBI'}
            </span>
          </div>
        )}

        <section className="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Thông tin chung
          </h2>
          <div className="grid gap-4">
            <label className="block">
              <span className={labelClass}>
                Dự án hoặc mục đích <em className="not-italic text-red-600">*</em>
              </span>
              <span className={hintClass}>Dùng để đối chiếu khi quyết toán và khi tra lịch sử.</span>
              <input
                className={`${inputClass} mt-2`}
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="Ví dụ: Quay TVC khách hàng ABC"
                maxLength={200}
              />
            </label>

            <fieldset className="block">
              <legend className={labelClass}>
                Mục đích mượn <em className="not-italic text-red-600">*</em>
              </legend>
              <span className={hintClass}>
                Đây là thứ quyết định phiếu cần mấy chữ ký, không phải địa điểm hay giá trị máy.
              </span>
              <div className="mt-2 grid max-w-lg gap-2 sm:grid-cols-2">
                {PURPOSE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                      purpose === option.value
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10'
                        : 'border-slate-300 hover:bg-slate-50 dark:border-white/[0.12] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="purpose"
                        value={option.value}
                        checked={purpose === option.value}
                        onChange={() => setPurpose(option.value)}
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {option.label}
                      </span>
                    </span>
                    <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                      {option.hint}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className={labelClass}>
                Địa điểm sử dụng <em className="not-italic text-red-600">*</em>
              </span>
              <span className={hintClass}>
                Ghi lại để biết máy đi đâu. Địa điểm KHÔNG còn làm thay đổi số cấp duyệt — mục
                đích mượn mới quyết định.
              </span>
              <input
                className={`${inputClass} mt-2 max-w-sm`}
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="Ví dụ: Studio, Đà Nẵng…"
                maxLength={200}
              />
            </label>

            {/* DẢI CHIP CHỌN NHANH CA QUAY 1 CHẠM */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  ⚡ Chọn nhanh ca quay:
                </span>
                {quickShiftPresets.map((preset) => {
                  const isActive =
                    fromTime === preset.fromTime && toTime === preset.toTime;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => applyShiftPreset(preset.fromTime, preset.toTime)}
                      className={`min-h-[40px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'border-blue-600 bg-blue-600 text-white shadow-2xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
                <div className="block">
                  <span className={labelClass}>Thời điểm nhận</span>
                  <DateTimePicker className="mt-2" value={fromTime} onChange={setFromTime} />
                </div>
                <div className="block">
                  <span className={labelClass}>Thời điểm trả</span>
                  <DateTimePicker className="mt-2" value={toTime} onChange={setToTime} />
                </div>
              </div>
            </div>

            {timeProblem && (
              <p className="text-sm font-semibold text-red-600 dark:text-red-400">{timeProblem}</p>
            )}

            <div className="border-t border-slate-100 pt-4 dark:border-white/[0.06]">
              <label className="block">
                <span className={labelClass}>Ghi chú cho thủ kho & người duyệt (Tùy chọn)</span>
                <span className={hintClass}>
                  Nêu rõ kịch bản quay, yêu cầu phụ kiện đặc biệt, hoặc ghi chú bàn giao nếu có.
                </span>
                <textarea
                  className={`${inputClass} mt-2`}
                  rows={2}
                  value={note}
                  maxLength={2000}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nhập ghi chú thêm cho phiếu mượn này…"
                />
              </label>

              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className={labelClass}>Ảnh đính kèm từ người mượn (Tùy chọn)</span>
                    <span className={hintClass}>
                      Đính kèm ảnh hiện trường, danh sách thiết bị cần khớp hoặc tài liệu quay (tối đa 5 ảnh).
                    </span>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void onPickPhotos(e.target.files);
                    }}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      void onPickPhotos(e.target.files);
                    }}
                  />
                  {photoError && (
                    <p
                      role="alert"
                      className="mb-2 whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
                    >
                      {photoError}
                    </p>
                  )}
                  {photos.length < 5 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {isMobile ? (
                        <>
                          <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 shadow-2xs hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 transition-all"
                          >
                            <span>📷</span> Chụp ảnh bằng Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] transition-all"
                          >
                            🖼️ Chọn từ thư viện
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] transition-all"
                          >
                            🖼️ Thêm ảnh từ máy tính
                          </button>
                          {!ticketMode && (
                            <button
                              type="button"
                              onClick={() => setQrModalOpen(true)}
                              className="flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 shadow-2xs hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 transition-all"
                            >
                              <span>📱</span> Quét QR để chụp bằng điện thoại
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>

                {photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {photos.map((p, idx) => (
                      <div
                        key={p.previewUrl || idx}
                        className="group relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-slate-800"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.previewUrl}
                          alt={p.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          className="absolute top-0 right-0 flex h-10 w-10 items-start justify-end p-1 cursor-pointer"
                          title="Xoá ảnh"
                          aria-label="Xoá ảnh"
                        >
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[10px] text-white opacity-90 hover:bg-red-600 transition">
                            ✕
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5 dark:border-white/[0.06]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Thiết bị cần mượn
            </h2>
            <span className="text-xs text-slate-400">
              chọn theo model, kho gán máy cụ thể khi bàn giao
            </span>
          </div>

          <div className="flex flex-col gap-3 p-5">
            {lines.map((line, i) => {
              const label = line.availability
                ? availabilityLabel(line.availability.available, line.quantity)
                : null;
              const model = models.find((m) => m.id === line.modelId);
              const options = selectableModels(models, lineModelIds, i);
              const modelSelectOptions = [
                { value: '', label: '— Chọn model thiết bị —' },
                ...options.map((m) => ({
                  value: m.id,
                  label: `${m.name} · ${m.categoryName} (${m.totalUnits} máy)`,
                })),
              ];
              return (
                <div
                  key={line.uid}
                  className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_13rem_2.5rem]"
                >
                  <FilterSelect
                    searchable
                    searchPlaceholder="Gõ tên model hoặc danh mục..."
                    placeholder="— Chọn model thiết bị —"
                    value={line.modelId}
                    onChange={(val) => setLine(line.uid, { modelId: val })}
                    options={modelSelectOptions}
                    className="w-full min-w-0"
                    triggerClassName="w-full min-w-0 h-auto min-h-[38px] py-1.5 rounded-lg [&_span]:max-w-none [&_span]:whitespace-normal [&_span]:break-words"
                  />
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    aria-label="Số lượng"
                    className={inputClass}
                    value={line.quantityText ?? line.quantity}
                    step={1}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const n = Math.floor(Number(raw));
                      if (raw.trim() === '' || !Number.isFinite(n) || n < 1)
                        setLine(line.uid, { quantityText: raw });
                      else setLine(line.uid, { quantity: n, quantityText: undefined });
                    }}
                    onBlur={() => {
                      if (line.quantityText !== undefined)
                        setLine(line.uid, { quantityText: undefined });
                    }}
                  />
                  <div className="flex items-center">
                    {line.checking ? (
                      <span className="text-xs text-slate-400">Đang kiểm tra…</span>
                    ) : label && line.availability ? (
                      <span
                        className={`rounded-lg px-3 py-2 text-xs font-semibold ${TONE_CLASS[label.tone]}`}
                        title={
                          line.availability.bufferMinutes > 0
                            ? `Đã tính buffer kiểm tra ${line.availability.bufferMinutes} phút sau khi trả`
                            : undefined
                        }
                      >
                        {model && line.quantity > model.totalUnits
                          ? `Model chỉ có ${model.totalUnits} máy`
                          : `${label.text}${model ? ` · kho có ${model.totalUnits}` : ''}`}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {!line.modelId ? 'Chọn model' : rangeValid ? 'Chưa kiểm tra được số máy' : 'Chọn khoảng thời gian'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(line.uid)}
                    disabled={lines.length === 1}
                    className={`min-h-[40px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-500 hover:border-red-300 hover:text-red-600 disabled:opacity-40 dark:border-white/[0.12] sm:h-[38px] sm:min-h-0 sm:px-0 sm:text-base ${lines.length === 1 ? 'hidden sm:block' : ''}`}
                    title="Xoá dòng"
                    aria-label="Xoá dòng thiết bị này"
                  >
                    <span className="sm:hidden">Xoá dòng thiết bị này</span>
                    <span className="hidden sm:inline">×</span>
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={addLine}
              disabled={addLineDisabled}
              title={addLineDisabled ? 'Đã khai hết model đang có trong kho' : undefined}
              className="self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent dark:border-white/[0.12] dark:text-slate-300 dark:hover:bg-white/[0.05]"
            >
              + Thêm dòng thiết bị
            </button>
            <p className="text-xs text-slate-400">
              Mỗi model chỉ khai một dòng — cần nhiều máy cùng loại thì tăng số lượng của dòng đó.
            </p>
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-4 lg:self-start">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Tóm tắt phiếu
          </h2>
          <dl className="flex flex-col gap-3 text-sm">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-slate-400">Khoảng mượn</dt>
              <dd className="mt-0.5 text-slate-900 dark:text-white">
                {rangeValid
                  ? `${fmtNoSeconds(fromTime)} → ${fmtNoSeconds(toTime)}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-slate-400">Số dòng</dt>
              <dd className="mt-0.5 text-slate-900 dark:text-white">{filledLines.length} dòng</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-slate-400">Tổng số máy</dt>
              <dd className="mt-0.5 text-slate-900 dark:text-white">
                {quantityDraftInvalid ? '—' : `${totalUnits} máy`}
              </dd>
            </div>
          </dl>

          {shortLines.length > 0 && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
              Không đủ máy trong khung giờ này:{' '}
              {shortLines
                .map(
                  (l) =>
                    `${models.find((m) => m.id === l.modelId)?.name ?? 'thiết bị'} còn ${l.availability!.available}, xin ${l.quantity}`,
                )
                .join('; ')}
              . Giảm số lượng, đổi thời gian hoặc bỏ dòng đó để gửi phiếu.
            </p>
          )}

          {quantityDraftInvalid && (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
              Nhập số lượng từ 1 trở lên cho từng dòng thiết bị.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
            >
              {error}
              {duplicateCode && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={submitAsNewRequest}
                    disabled={submitting || sessionExpired}
                    className="min-h-[40px] rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Gửi thành phiếu mới
                  </button>
                  {!ticketMode && (
                    <button
                      type="button"
                      onClick={() => router.push(`/dashboard/equipment/borrow-history?created=${duplicateCode}`)}
                      className="min-h-[40px] rounded-lg border border-red-300 px-3 text-xs font-bold text-red-700 hover:bg-red-100 dark:text-red-300"
                    >
                      Mở phiếu {duplicateCode}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit}
            className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-white/[0.08]"
          >
            {submitting ? 'Đang gửi…' : 'Gửi yêu cầu'}
          </button>
        </div>
      </aside>

      {!ticketMode && qrModalOpen && (
        <MobileBorrowQRModal
          open={qrModalOpen}
          onClose={() => setQrModalOpen(false)}
        />
      )}
    </div>
  );
}

export default function NewRequestPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Đang tải…</div>}>
      <NewRequestPageInner />
    </Suspense>
  );
}
