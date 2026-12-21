'use client';

/**
 * Nhật ký toàn bộ lượt mượn của kho.
 *
 * Hỗ trợ 2 chế độ xem:
 *   1. Theo từng thiết bị (chi tiết từng máy đã giao/nhận)
 *   2. Thống kê theo phiếu mượn (tổng hợp theo từng phiếu mượn REQ-...)
 *
 * Kèm ô tìm kiếm thông minh "Tất cả chỉ tiêu" + Bộ lọc trạng thái + Khoảng ngày.
 */

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { borrowHistoryLabel } from '@/lib/equipment/borrow-history-label';
import { buildBorrowLogQuery } from '@/lib/equipment/borrow-log-query';
import {
  cancelRequest,
  decideExtension,
  deleteRequest,
  fetchBorrowHistoryLog,
  fetchRequest,
  fetchRequests,
  type BorrowLogRow,
  type BorrowRequest,
  type RequestIncidentItem,
} from '@/lib/equipment/request-api';
import { conditionLabel, statusLabel } from '@/lib/equipment/status-label';
import { ResolveIncidentModal } from '@/components/equipment/ResolveIncidentModal';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { borrowLogLoadError, viewForQuickFilter } from '@/lib/equipment/borrow-log-view';
import { photoSrc } from '@/lib/equipment/api';
import {
  INCIDENT_STATUS_LABEL,
  approvalProgressText,
  incidentKindLabel,
  isExtensionPending,
  isIncidentClosed,
  openIncidentCount,
} from '@/lib/equipment/extension-incident-helpers';
import { DatePicker } from '@/components/ui/DatePicker';
import FilterSelect from '@/app/dashboard/externalChannels/components/FilterSelect';
import dynamic from 'next/dynamic';
import { EquipmentAlertBanner } from '@/components/equipment/EquipmentAlertBanner';
import { useAuthStore } from '@/store/auth-store';
import { canManageCatalog } from '@/lib/equipment/catalog-permissions';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';
import {
  DEFAULT_BORROW_LOG_VIEW,
  HOLDING_STATUSES,
  REQUEST_STATUS_FILTER_OPTIONS,
  canCancelRequest,
  canDeleteRequest,
  requestStatusBadge,
  type RequestStatusTone,
} from '@/lib/equipment/request-status';
import {
  type EquipmentQuickFilter,
  QUICK_FILTER_OPTIONS,
  computeQuickFilterCounts,
  filterRequestsByQuickFilter,
  isRequestOverdue,
  isRequestExpiringSoon,
} from '@/lib/equipment/quick-filters';
import { matchesFoldedSearch } from '@/lib/utils/fold-vietnamese';

// Hộp thoại chỉ tải JS khi người dùng mở.
const BorrowPrintModal = dynamic(() =>
  import('@/components/equipment/BorrowPrintModal').then((m) => m.BorrowPrintModal),
);
const IncidentReportModal = dynamic(() =>
  import('@/components/equipment/IncidentReportModal').then((m) => m.IncidentReportModal),
);
const ExtensionRequestModal = dynamic(() =>
  import('@/components/equipment/ExtensionRequestModal').then((m) => m.ExtensionRequestModal),
);
const MobileBorrowQRModal = dynamic(() =>
  import('@/components/equipment/MobileBorrowQRModal').then((m) => m.MobileBorrowQRModal),
);

const cardClass =
  'rounded-2xl border border-slate-200 bg-white shadow-sm ' +
  'dark:border-white/[0.08] dark:bg-[#141821] dark:shadow-none';

const TONE_CLASS: Record<string, string> = {
  ok: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20',
  busy: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20',
  maint: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:border-amber-500/20',
  bad: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20',
  wait: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:border-white/[0.1]',
};

const ASSET_STATUS_OPTIONS = [
  { value: '', label: '⚡ Tất cả trạng thái' },
  { value: 'HOLDING', label: 'Đang mượn' },
  { value: 'OVERDUE', label: 'Quá hạn' },
  { value: 'RETURNED', label: 'Đã trả' },
];

const REQUEST_STATUS_OPTIONS = REQUEST_STATUS_FILTER_OPTIONS;

/** Tông màu cho từng trạng thái phiếu. Nhãn và danh sách trạng thái nằm ở `request-status.ts`. */
const REQUEST_TONE_CLASS: Record<RequestStatusTone, string> = {
  draft:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:border-white/[0.1]',
  pending:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20',
  approved:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-300 dark:border-blue-500/20',
  preparing:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/10 dark:text-indigo-300 dark:border-indigo-500/20',
  onLoan:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20',
  partial:
    'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/10 dark:text-cyan-300 dark:border-cyan-500/20',
  closed:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:border-white/[0.1]',
  rejected:
    'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/20',
  cancelled:
    'bg-slate-100 text-slate-500 border-slate-200 dark:bg-white/[0.06] dark:text-slate-400 dark:border-white/[0.1]',
};

const inputClass =
  'rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 ' +
  'focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-white/[0.08] dark:bg-[#0f131a] dark:text-slate-100';

const fmt = (value: string | null | Date) =>
  value ? new Date(value).toLocaleDateString('vi-VN') : '—';

/** Ngày kèm giờ cho hạn mượn/trả: người mượn cần biết trả lúc mấy giờ, không chỉ ngày nào. */
const fmtDateTime = (value: string | null | Date) =>
  value
    ? new Date(value).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—';

function BorrowHistoryLogPageInner() {
  const searchParams = useSearchParams();
  const createdCode = searchParams?.get('created');
  const user = useAuthStore((s) => s.user);
  const isManager = canManageCatalog(user?.roles, user?.team);

  // Chế độ xem: ai cũng mở vào bảng phiếu ('REQUEST'); Quản lý kho có thêm tab 'ASSET'.
  const [viewMode, setViewMode] = useState<'ASSET' | 'REQUEST'>(DEFAULT_BORROW_LOG_VIEW);

  // Bộ lọc
  const [quickFilter, setQuickFilter] = useState<EquipmentQuickFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  // Tab theo thiết bị tìm phía server: đợi người dùng gõ xong mới gọi.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  // Dữ liệu lượt mượn theo thiết bị
  const [assetRows, setAssetRows] = useState<BorrowLogRow[]>([]);
  const [totalAssetRows, setTotalAssetRows] = useState(0);
  const [pageSize, setPageSize] = useState(20);

  // Dữ liệu phiếu mượn
  const [requests, setRequests] = useState<BorrowRequest[]>([]);

  const [dismissSuccessBanner, setDismissSuccessBanner] = useState(false);

  useEffect(() => {
    if (createdCode) {
      setDismissSuccessBanner(false);
    }
  }, [createdCode]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal chi tiết phiếu & In phiếu
  const [selectedRequest, setSelectedRequest] = useState<BorrowRequest | null>(null);
  const [printingRequest, setPrintingRequest] = useState<BorrowRequest | null>(null);
  const [incidentModalRequest, setIncidentModalRequest] = useState<BorrowRequest | null>(null);
  const [resolvingIncident, setResolvingIncident] = useState<RequestIncidentItem | null>(null);
  const [extensionModalRequest, setExtensionModalRequest] = useState<BorrowRequest | null>(null);
  // Lỗi của thao tác trong cửa sổ chi tiết hiện ngay trong cửa sổ, không rơi xuống sau lớp phủ.
  const [modalError, setModalError] = useState('');
  const [confirmingCancel, setConfirmingCancel] = useState<BorrowRequest | null>(null);
  const [mobileQrOpen, setMobileQrOpen] = useState(false);
  const [rejectingExtension, setRejectingExtension] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [decidingExtension, setDecidingExtension] = useState(false);
  const decidingExtRef = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const cancellingRef = useRef(false);
  const [deletingRequest, setDeletingRequest] = useState<BorrowRequest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const { onBackdropClick: onDetailBackdropClick } = useEquipmentModal({
    open: Boolean(selectedRequest && !confirmingCancel && !deletingRequest && !resolvingIncident),
    busy: cancelling || decidingExtension,
    allowBackdropClose: true,
    onClose: () => setSelectedRequest(null),
  });

  // Mỗi lần tải mang một số thứ tự; chỉ lần mới nhất được ghi vào màn hình. Không có thì lượt tải
  // cũ (lúc thông tin đăng nhập chưa kịp nạp, hay trước khi đổi tab) về sau và đè lên dữ liệu đúng.
  const loadSeq = useRef(0);

  // Load dữ liệu
  const load = useCallback(() => {
    const seq = ++loadSeq.current;
    const isLatest = () => seq === loadSeq.current;
    setLoading(true);
    setError('');

    // Một lời gọi đủ cho cả thống kê lẫn danh sách; lọc trạng thái làm ở trình duyệt (BE tự lọc owner_id cho Member).
    const requestsLoad = fetchRequests().then((rows) => {
      if (isLatest()) setRequests(rows);
    });

    if (isManager && viewMode === 'ASSET') {
      requestsLoad.catch(() => {});
      fetchBorrowHistoryLog({ ...(buildBorrowLogQuery({ status, from, to, page }) as object), ...(debouncedSearch ? { q: debouncedSearch } : {}) } as never)
        .then((res) => {
          if (!isLatest()) return;
          setAssetRows(res.rows);
          setTotalAssetRows(res.total);
          setPageSize(res.pageSize);
        })
        .catch((e: unknown) => {
          if (!isLatest()) return;
          setError(borrowLogLoadError(e, { isManager, fallback: 'Không đọc được nhật ký mượn.' }));
        })
        .finally(() => {
          if (isLatest()) setLoading(false);
        });
    } else {
      // Tab "Theo từng thiết bị" cần con số ngay, không đợi bấm sang mới biết có bao nhiêu lượt.
      if (isManager) {
        fetchBorrowHistoryLog({ ...(buildBorrowLogQuery({ status, from, to, page: 1, pageSize: 1 }) as object), ...(debouncedSearch ? { q: debouncedSearch } : {}) } as never)
          .then((res) => {
            if (isLatest()) setTotalAssetRows(res.total);
          })
          .catch(() => {});
      }
      requestsLoad
        .catch((e: unknown) => {
          if (!isLatest()) return;
          setError(
            borrowLogLoadError(e, { isManager, fallback: 'Không đọc được danh sách phiếu mượn.' }),
          );
        })
        .finally(() => {
          if (isLatest()) setLoading(false);
        });
    }
  }, [isManager, viewMode, status, from, to, page, debouncedSearch]);

  // Thông báo thành công tự tắt; thông báo lỗi giữ tới khi người dùng đóng.
  useEffect(() => {
    if (notice?.tone !== 'ok') return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const confirmDelete = async () => {
    // Chặn bấm trùng bằng ref chứ không bằng state: hai cú bấm xử lý trong cùng một đợt cập nhật
    // dùng chung closure, lúc đó `deleting` vẫn là false và API bị gọi hai lần.
    if (!deletingRequest || deletingRef.current) return;
    deletingRef.current = true;
    const target = deletingRequest;
    setDeleting(true);
    setNotice(null);
    try {
      await deleteRequest(target.id);
      // Gỡ dòng tại chỗ, KHÔNG tải lại cả trang: tải lại bật vòng "Đang tải…" thay cả bảng (mất
      // chỗ đang cuộn), và nếu lần tải đó lỗi mạng thì bảng trắng trơn dù phiếu đã xoá xong.
      setRequests((rows) => rows.filter((r) => r.id !== target.id));
      setDeletingRequest(null);
      if (selectedRequest?.id === target.id) setSelectedRequest(null);
      setNotice({ tone: 'ok', text: `Đã xoá phiếu ${target.request_code} khỏi nhật ký.` });
    } catch (e: unknown) {
      setDeletingRequest(null);
      setNotice({
        tone: 'error',
        text: apiErrorMessage(e, `Không xoá được phiếu ${target.request_code}.`),
      });
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  // Dòng danh sách thiếu phần "Kết quả nhận trả": mở ngay bằng dòng đó rồi thay bằng bản chi tiết.
  const openRequest = useCallback((request: BorrowRequest | null) => {
    setSelectedRequest(request);
    if (!request) return;
    void fetchRequest(request.id)
      .then((full) => setSelectedRequest((current) => (current?.id === full.id ? full : current)))
      .catch(() => undefined);
  }, []);

  const cancel = async (request: BorrowRequest) => {
    if (cancellingRef.current) return;
    cancellingRef.current = true;
    setCancelling(true);
    setModalError('');
    setNotice(null);
    try {
      await cancelRequest(request.id);
      setConfirmingCancel(null);
      setSelectedRequest(null);
      setNotice({ tone: 'ok', text: `Đã huỷ phiếu ${request.request_code}, máy đã được nhả chỗ.` });
      load();
    } catch (e: unknown) {
      setConfirmingCancel(null);
      setModalError(apiErrorMessage(e, 'Không huỷ được phiếu.'));
      // Thua đua (vừa có người duyệt/huỷ): tải lại để trạng thái và nút trong hộp đúng với thực tế.
      if ((e as { response?: { status?: number } })?.response?.status === 409) {
        load();
        openRequest(request);
      }
    } finally {
      cancellingRef.current = false;
      setCancelling(false);
    }
  };

  const handleDecideExtension = async (request: BorrowRequest, decision: 'APPROVED' | 'REJECTED') => {
    if (decidingExtRef.current) return;
    decidingExtRef.current = true;
    setDecidingExtension(true);
    setModalError('');
    setNotice(null);
    try {
      await decideExtension(request.id, {
        decision,
        reason: decision === 'REJECTED' ? rejectionReason.trim() : undefined,
      });
      setRejectingExtension(false);
      setRejectionReason('');
      setSelectedRequest(null);
      setNotice({
        tone: 'ok',
        text: decision === 'APPROVED' ? `Đã duyệt gia hạn phiếu ${request.request_code}.` : `Đã từ chối gia hạn phiếu ${request.request_code}.`,
      });
      load();
    } catch (e: unknown) {
      setModalError(apiErrorMessage(e, 'Không xử lý được quyết định gia hạn.'));
    } finally {
      decidingExtRef.current = false;
      setDecidingExtension(false);
    }
  };

  useEffect(() => {
    setModalError('');
    setRejectingExtension(false);
  }, [selectedRequest?.id]);

  // Reset page khi thay đổi filter
  const changeFilter = (apply: () => void) => {
    apply();
    setPage(1);
  };

  const handleResetFilters = () => {
    setQuickFilter('ALL');
    setSearchQuery('');
    setStatus('');
    setFrom('');
    setTo('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery || status || from || to || quickFilter !== 'ALL',
  );

  // Tính số lượng thống kê cho các nút lọc nhanh 1 chạm
  const quickFilterCounts = useMemo(() => computeQuickFilterCounts(requests), [requests]);

  // Lọc tìm kiếm đa năng trên tập dữ liệu ASSET
  const filteredAssetRows = useMemo(() => {
    let rows = assetRows;
    if (quickFilter === 'OVERDUE') {
      rows = rows.filter((r) => r.status === 'OVERDUE');
    }
    // Tìm kiếm đã làm phía server trên toàn bộ nhật ký, ở đây không lọc lại theo trang.
    return rows;
  }, [assetRows, quickFilter]);

  // Lọc tìm kiếm đa năng, bộ lọc nhanh 1 chạm và khoảng ngày trên tập dữ liệu REQUEST
  const filteredRequests = useMemo(() => {
    let result = requests;
    if (status) {
      result = result.filter((r) => r.status === status);
    }
    if (quickFilter !== 'ALL') {
      result = filterRequestsByQuickFilter(result, quickFilter);
    }
    if (searchQuery.trim()) {
      result = result.filter((r) => {
        const models = r.lines?.map((l) => l.model.name).join(' ') || '';
        const assetCodes =
          r.lines
            ?.flatMap((l) => (l.reservations ?? []).map((res) => res.asset?.asset_code ?? ''))
            .join(' ') || '';
        return matchesFoldedSearch(searchQuery, [
          r.request_code,
          r.project,
          r.place,
          r.department?.name,
          r.owner_name,
          models,
          assetCodes,
        ]);
      });
    }
    if (from) {
      // Ngày chọn là ngày theo giờ máy người dùng; new Date('YYYY-MM-DD') lại hiểu là nửa đêm UTC.
      const fromDate = new Date(`${from}T00:00:00`).getTime();
      result = result.filter((r) => new Date(r.from_time).getTime() >= fromDate);
    }
    if (to) {
      const toDate = new Date(`${to}T00:00:00`);
      toDate.setHours(23, 59, 59, 999);
      const toTime = toDate.getTime();
      result = result.filter((r) => new Date(r.from_time).getTime() <= toTime);
    }
    return result;
  }, [requests, quickFilter, searchQuery, from, to, status]);

  // Thống kê nhanh tổng quan toàn hệ thống
  const stats = useMemo(() => {
    const totalRequests = requests.length;
    const pending = requests.filter((r) => r.status === 'PENDING_APPROVAL').length;
    const onLoan = requests.filter((r) => HOLDING_STATUSES.includes(r.status)).length;
    const overdue = requests.filter(
      (r) => HOLDING_STATUSES.includes(r.status) && new Date(r.to_time) < new Date(),
    ).length;
    const completed = requests.filter((r) => r.status === 'CLOSED').length;
    const rejected = requests.filter(
      (r) => r.status === 'REJECTED' || r.status === 'CANCELLED',
    ).length;

    return {
      totalRequests,
      pending,
      onLoan,
      overdue,
      completed,
      rejected,
      assetTotal: totalAssetRows,
      assetHolding: assetRows.filter((r) => r.status === 'HOLDING').length,
      assetOverdue: assetRows.filter((r) => r.status === 'OVERDUE').length,
      assetReturned: assetRows.filter((r) => r.status === 'RETURNED').length,
    };
  }, [requests, totalAssetRows, assetRows]);

  const totalPages = Math.max(1, Math.ceil(totalAssetRows / pageSize));

  return (
    <div className="min-h-screen bg-slate-50/50 pb-24 dark:bg-[#0b0e13]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-6">
        {/* HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/dashboard/equipment"
              className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-colors"
            >
              ← Quay lại danh sách kho
            </Link>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {isManager ? 'Nhật ký mượn thiết bị' : 'Phiếu mượn & Lịch sử của tôi'}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isManager
                ? 'Thống kê toàn bộ các trạng thái: Chờ duyệt, Đang mượn, Quá hạn, Đã hoàn tất và Bị từ chối.'
                : 'Xem danh sách các phiếu mượn bạn đã tạo, tiến độ duyệt và lịch sử mượn trả.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {isManager && (
              <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-white/[0.06]">
                <button
                  onClick={() => {
                    setViewMode('ASSET');
                    setStatus('');
                    setPage(1);
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all',
                    viewMode === 'ASSET'
                      ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                  )}
                >
                  <span>📦</span>
                  Theo từng thiết bị ({stats.assetTotal} lượt)
                </button>
                <button
                  onClick={() => {
                    setViewMode('REQUEST');
                    setStatus('');
                    setPage(1);
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all',
                    viewMode === 'REQUEST'
                      ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                  )}
                >
                  <span>📑</span>
                  Thống kê theo phiếu ({stats.totalRequests} phiếu)
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileQrOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-bold text-blue-700 shadow-2xs hover:bg-blue-100 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300 transition-all"
            >
              <span>📱</span> Quét QR điện thoại
            </button>

            <Link
              href="/dashboard/equipment/new-request"
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition-all"
            >
              <span>+</span> Tạo phiếu mới
            </Link>
          </div>
        </div>

        {/* CẢNH BÁO QUÁ HẠN & SẮP ĐẾN HẠN TRẢ */}
        <EquipmentAlertBanner
          onSelectRequest={(id) => openRequest(requests.find((r) => r.id === id) ?? null)}
          className="mt-4"
        />

        {/* THÔNG BÁO TẠO PHIẾU THÀNH CÔNG NẾU CÓ */}
        {createdCode && !dismissSuccessBanner && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 p-4 text-sm text-emerald-900 shadow-sm dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">🎉</span>
              <div>
                <span className="font-bold">Đã tạo thành công phiếu {createdCode}!</span>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                  Phiếu đang ở trạng thái <strong className="font-semibold">Chờ duyệt</strong>. Bạn có thể theo dõi tiến độ duyệt và kết quả ngay tại danh sách bên dưới.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDismissSuccessBanner(true);
                const url = new URL(window.location.href);
                url.searchParams.delete('created');
                window.history.replaceState({}, '', url.toString());
              }}
              aria-label="Đóng thông báo"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-emerald-700 hover:bg-emerald-100 hover:text-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-500/20 transition-colors cursor-pointer"
              title="Đóng thông báo"
            >
              ✕
            </button>
          </div>
        )}

        {/* THÔNG BÁO KẾT QUẢ XOÁ — cố định mép trên màn hình, nổi trên cả modal chi tiết, để thấy
            được dù đang cuộn giữa bảng hay đang mở chi tiết phiếu. Đặt mép trên chứ không đáy:
            trên điện thoại, toast lỗi ở đáy che nút Đóng/In phiếu của modal. */}
        {notice && (
          <div
            role={notice.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'fixed top-20 left-1/2 z-[1100] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start justify-between gap-3 rounded-xl border p-3 text-sm shadow-lg',
              notice.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-950 dark:text-red-200',
            )}
          >
            <span>
              {notice.tone === 'ok' ? '✅ ' : '⚠️ '}
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg opacity-70 hover:opacity-100"
              title="Đóng thông báo"
            >
              ✕
            </button>
          </div>
        )}

        {/* THẺ THỐNG KÊ TOÀN DIỆN MỌI TRẠNG THÁI */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className={cn(cardClass, 'p-3')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Tổng số phiếu
            </span>
            <div className="mt-1 text-xl font-black text-slate-900 dark:text-white">
              {stats.totalRequests}
            </div>
          </div>
          <div className={cn(cardClass, 'p-3 border-l-4 border-l-amber-500')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Chờ duyệt
            </span>
            <div className="mt-1 text-xl font-black text-amber-600 dark:text-amber-400">
              {stats.pending}
            </div>
          </div>
          <div className={cn(cardClass, 'p-3 border-l-4 border-l-blue-500')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Đang mượn
            </span>
            <div className="mt-1 text-xl font-black text-blue-600 dark:text-blue-400">
              {stats.onLoan}
            </div>
          </div>
          <div className={cn(cardClass, 'p-3 border-l-4 border-l-red-500')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Quá hạn trả
            </span>
            <div className="mt-1 text-xl font-black text-red-600 dark:text-red-400">
              {stats.overdue}
            </div>
          </div>
          <div className={cn(cardClass, 'p-3 border-l-4 border-l-emerald-500')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Đã hoàn tất
            </span>
            <div className="mt-1 text-xl font-black text-emerald-600 dark:text-emerald-400">
              {stats.completed}
            </div>
          </div>
          <div className={cn(cardClass, 'p-3 border-l-4 border-l-slate-400')}>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Từ chối / Huỷ
            </span>
            <div className="mt-1 text-xl font-black text-slate-500 dark:text-slate-400">
              {stats.rejected}
            </div>
          </div>
        </div>

        {/* THANH TÌM KIẾM VÀ BỘ LỌC TỔNG HỢP */}
        <section className={cn(cardClass, 'mt-4 p-3.5 sm:p-4')}>
          {/* BỘ LỌC NHANH 1 CHẠM */}
          <div className="mb-3.5 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3 dark:border-white/[0.06]">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
              <span>⚡</span> Lọc nhanh:
            </span>
            {QUICK_FILTER_OPTIONS.map((opt) => {
              const count = opt.badgeCount(quickFilterCounts);
              const isActive = quickFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    changeFilter(() => {
                      const next = isActive && opt.key !== 'ALL' ? 'ALL' : opt.key;
                      setQuickFilter(next);
                      const nextView = viewForQuickFilter(viewMode);
                      if (nextView.resetStatus) setStatus('');
                      setViewMode(nextView.viewMode);
                    });
                  }}
                  className={cn(
                    'flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition-all cursor-pointer',
                    isActive
                      ? opt.activeClass
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]',
                  )}
                >
                  <span>{opt.icon}</span>
                  <span>{opt.label}</span>
                  <span
                    className={cn(
                      'ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      isActive
                        ? 'bg-white/80 text-slate-900 dark:bg-black/40 dark:text-white'
                        : opt.badgeStyle,
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Ô TÌM KIẾM TẤT CẢ CHỈ TIÊU */}
            <div className="lg:col-span-1">
              <input
                className={cn(inputClass, 'w-full')}
                placeholder="🔍 Tìm theo tất cả chỉ tiêu…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* BỘ LỌC TRẠNG THÁI */}
            <div>
              <FilterSelect
                value={status}
                onChange={(val) => changeFilter(() => setStatus(val))}
                options={viewMode === 'ASSET' ? ASSET_STATUS_OPTIONS : REQUEST_STATUS_OPTIONS}
                placeholder={
                  viewMode === 'ASSET' ? '⚡ Tất cả trạng thái' : '⚡ Tất cả trạng thái phiếu'
                }
                className="w-full"
                triggerClassName="w-full h-[38px] rounded-xl [&_span]:max-w-none"
              />
            </div>

            {/* KHOẢNG NGÀY: TỪ */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Từ
              </span>
              <div className="w-full">
                <DatePicker value={from} onChange={(v) => changeFilter(() => setFrom(v))} />
              </div>
            </div>

            {/* KHOẢNG NGÀY: ĐẾN */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Đến
              </span>
              <div className="w-full">
                <DatePicker value={to} onChange={(v) => changeFilter(() => setTo(v))} />
              </div>
            </div>
          </div>

          {/* DÒNG HIỂN THỊ KẾT QUẢ VÀ NÚT XOÁ LỌC */}
          {hasActiveFilters && (
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-white/[0.06]">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Đang lọc theo:{' '}
                {[
                  quickFilter !== 'ALL'
                    ? `Lọc nhanh "${QUICK_FILTER_OPTIONS.find((o) => o.key === quickFilter)?.label}"`
                    : '',
                  searchQuery ? `Từ khóa "${searchQuery}"` : '',
                  status ? `Trạng thái` : '',
                  from ? `Từ ${from}` : '',
                  to ? `Đến ${to}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              <button
                onClick={handleResetFilters}
                className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
              >
                ✕ Xoá bộ lọc
              </button>
            </div>
          )}
        </section>

        {/* NỘI DUNG BẢNG DỮ LIỆU */}
        <section className={cn(cardClass, 'mt-4 overflow-hidden')}>
          {loading && (
            <div className="p-12 text-center text-slate-500">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent mb-2" />
              <p className="text-sm">Đang tải nhật ký…</p>
            </div>
          )}

          {!loading && error && (
            <p className="p-8 text-center text-sm font-semibold text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          {/* ───────────────────────────────────────────────────────────── */}
          {/* CHẾ ĐỘ 1: XEM THEO TỪNG THIẾT BỊ                              */}
          {/* ───────────────────────────────────────────────────────────── */}
          {!loading && !error && viewMode === 'ASSET' && (
            <>
              {filteredAssetRows.length === 0 ? (
                <div className="p-12 text-center text-slate-500 dark:text-slate-400">
                  <p className="text-sm">Không có lượt mượn nào khớp bộ lọc.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02]">
                        <th className="px-4 py-3 font-semibold">Thiết bị</th>
                        <th className="px-4 py-3 font-semibold">Người mượn</th>
                        <th className="px-4 py-3 font-semibold">Dự án</th>
                        <th className="px-4 py-3 font-semibold">Ngày giao</th>
                        <th className="px-4 py-3 font-semibold">Hạn trả / Ngày trả</th>
                        <th className="px-4 py-3 font-semibold">Thời gian giữ / Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                      {filteredAssetRows.map((row, index) => {
                        const label = borrowHistoryLabel(row);
                        return (
                          <tr
                            key={`${row.assetId}-${row.handedOverAt}-${index}`}
                            className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="px-4 py-3 font-mono font-bold">
                              <Link
                                href={`/dashboard/equipment/assets/${encodeURIComponent(row.assetCode)}`}
                                className="text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {row.assetCode}
                              </Link>
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                              {row.borrowerName ?? 'Không rõ'}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {row.project ?? '—'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                              {fmtDateTime(row.handedOverAt)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                              {row.returnedAt ? (
                                <span>
                                  {fmtDateTime(row.returnedAt)}
                                  {row.returnNote && (
                                    <span className="mt-0.5 block font-sans text-[11px] text-slate-500 line-clamp-2" title={row.returnNote}>
                                      📝 {row.returnNote}
                                    </span>
                                  )}
                                </span>
                              ) : row.dueAt ? (
                                <span className="text-slate-500">Hạn: {fmtDateTime(row.dueAt)}</span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={cn(
                                  'inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold',
                                  TONE_CLASS[label.tone] ?? TONE_CLASS.wait,
                                )}
                              >
                                {label.text}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* PHÂN TRANG CHO BẢNG THEO MÁY */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-100 p-3 sm:px-4 dark:border-white/[0.06]">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Hiển thị {filteredAssetRows.length} / {totalAssetRows} lượt
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:text-slate-300"
                        >
                          ← Trang trước
                        </button>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          {page} / {totalPages}
                        </span>
                        <button
                          disabled={page >= totalPages}
                          onClick={() => setPage((p) => p + 1)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.08] dark:text-slate-300"
                        >
                          Trang sau →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* ───────────────────────────────────────────────────────────── */}
          {/* CHẾ ĐỘ 2: THỐNG KÊ THEO PHIẾU MƯỢN                             */}
          {/* ───────────────────────────────────────────────────────────── */}
          {!loading && !error && viewMode === 'REQUEST' && (
            <>
              {filteredRequests.length === 0 ? (
                <div className="p-12 text-center text-slate-500 dark:text-slate-400">
                  <p className="text-sm">Không có phiếu mượn nào khớp bộ lọc.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500 dark:border-white/[0.06] dark:bg-white/[0.02]">
                        <th className="px-4 py-3 font-semibold">Mã phiếu</th>
                        <th className="px-4 py-3 font-semibold">Người mượn & Bộ phận</th>
                        <th className="px-4 py-3 font-semibold">Dự án & Địa điểm</th>
                        <th className="px-4 py-3 font-semibold">Thiết bị mượn</th>
                        <th className="px-4 py-3 font-semibold">Thời gian mượn</th>
                        <th className="px-4 py-3 font-semibold">Trạng thái phiếu</th>
                        <th className="px-4 py-3 font-semibold text-right">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                      {filteredRequests.map((req) => {
                        const statusBadge = requestStatusBadge(req.status);
                        return (
                          <tr
                            key={req.id}
                            className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors"
                          >
                            <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                              {req.request_code}
                            </td>
                            <td className="px-4 py-3">
                              <span className="block font-semibold text-slate-900 dark:text-white">
                                {req.owner_name || '—'}
                              </span>
                              <span className="text-xs text-slate-400">
                                {req.department?.name || 'Chưa gán bộ phận'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="block max-w-[16rem] truncate font-medium text-slate-800 dark:text-slate-200" title={req.project}>
                                {req.project}
                              </span>
                              <span className="block max-w-[16rem] truncate text-xs text-slate-400" title={req.place}>
                                📍 {req.place || '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {req.lines?.map((line) => (
                                  <span
                                    key={line.id}
                                    className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/[0.06] dark:text-slate-200"
                                  >
                                    {line.model.name} ×{line.quantity}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                              <div>{fmtDateTime(req.from_time)}</div>
                              <div className="text-slate-400">đến {fmtDateTime(req.to_time)}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold',
                                    REQUEST_TONE_CLASS[statusBadge.tone],
                                  )}
                                >
                                  {statusBadge.label}
                                </span>
                                {isRequestOverdue(req.to_time, req.status) && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                                    <span>🚨</span> Quá hạn trả
                                  </span>
                                )}
                                {isRequestExpiringSoon(req.to_time, req.status) &&
                                  !isRequestOverdue(req.to_time, req.status) && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                      <span>⏰</span> Sắp hết hạn
                                    </span>
                                  )}
                                {req.extension?.status === 'PENDING' && (
                                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                    ⏳ Chờ duyệt gia hạn
                                  </span>
                                )}
                                {openIncidentCount(req) > 0 && (
                                  <span className="text-[10px] font-bold text-red-600 dark:text-red-400">
                                    ⚠️ {openIncidentCount(req)} sự cố chưa xử lý
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <Link
                                  href={`/dashboard/equipment/new-request?clone=${encodeURIComponent(req.id)}`}
                                  title="Tạo phiếu mới với cùng bộ thiết bị này"
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300 transition-colors"
                                >
                                  <span>🔁</span> Mượn lại
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => openRequest(req)}
                                  className="rounded-lg border border-slate-200 min-h-9 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-600 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-blue-500/10 dark:hover:text-blue-400 transition-colors"
                                >
                                  Xem
                                </button>
                                {canDeleteRequest(req, { isCatalogManager: isManager }) && (
                                  <button
                                    type="button"
                                    onClick={() => setDeletingRequest(req)}
                                    title={`Xoá phiếu ${req.request_code}`}
                                    className="rounded-lg border border-red-200 min-h-9 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10 transition-colors"
                                  >
                                    Xoá
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>

        {/* MODAL XEM NHANH CHI TIẾT PHIẾU MƯỢN */}
        {selectedRequest && (
          <div
            className="fixed inset-0 z-[1100] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-sm"
            onClick={onDetailBackdropClick}
          >
            <div
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto break-words rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/[0.1] dark:bg-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-white/[0.06]">
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Chi tiết phiếu mượn: {selectedRequest.request_code}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  aria-label="Đóng"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/[0.08] dark:hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-xs text-slate-400">Người mượn</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedRequest.owner_name || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Bộ phận</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedRequest.department?.name || '—'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs text-slate-400">Dự án & Địa điểm</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedRequest.project} ({selectedRequest.place})
                  </span>
                </div>

                <div>
                  <span className="block text-xs text-slate-400">Thời gian mượn</span>
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                    {fmtDateTime(selectedRequest.from_time)} → {fmtDateTime(selectedRequest.to_time)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-xs text-slate-400">Mục đích</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedRequest.purpose === 'PERSONAL' ? 'Việc riêng' : 'Việc công ty'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Tiến độ duyệt</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {approvalProgressText(selectedRequest)}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs text-slate-400 mb-1.5">Danh sách thiết bị</span>
                  <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]">
                    {selectedRequest.lines?.map((line) => (
                      <div
                        key={line.id}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          • {line.model.name}
                        </span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">
                          x{line.quantity}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-400">Trạng thái</span>
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    <span
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-semibold',
                        REQUEST_TONE_CLASS[requestStatusBadge(selectedRequest.status).tone],
                      )}
                    >
                      {requestStatusBadge(selectedRequest.status).label}
                    </span>
                    {isRequestOverdue(selectedRequest.to_time, selectedRequest.status) && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 dark:bg-red-500/20 dark:text-red-300">
                        <span>🚨</span> Quá hạn trả
                      </span>
                    )}
                  </div>
                </div>

                {/* THÔNG TIN GHI CHÚ & ẢNH ĐÍNH KÈM TỪ NGƯỜI TẠO NẾU CÓ */}
                {(selectedRequest.note || (selectedRequest.photos && selectedRequest.photos.length > 0)) && (
                  <div className="rounded-xl bg-slate-50 p-2.5 border border-slate-200 dark:bg-white/[0.03] dark:border-white/[0.08]">
                    {selectedRequest.note && (
                      <>
                        <span className="block text-[11px] font-semibold text-slate-500">Ghi chú mượn:</span>
                        <p className="text-xs text-slate-800 dark:text-slate-200 mt-0.5 whitespace-pre-wrap">
                          {selectedRequest.note}
                        </p>
                      </>
                    )}
                    {selectedRequest.photos && selectedRequest.photos.length > 0 && (
                      <div className={selectedRequest.note ? 'mt-2.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]' : ''}>
                        <span className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                          Ảnh đính kèm ({selectedRequest.photos.length}):
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {selectedRequest.photos.map((src, idx) => {
                            const fullUrl = photoSrc(src);
                            return (
                              <a
                                key={`${src}-${idx}`}
                                href={fullUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group block h-16 w-16 overflow-hidden rounded-lg border border-slate-200 bg-white hover:ring-2 hover:ring-blue-500 dark:border-white/[0.1] dark:bg-slate-800"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={fullUrl}
                                  alt={`Ảnh phiếu ${selectedRequest.request_code} #${idx + 1}`}
                                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* THÔNG TIN XIN GIA HẠN NẾU CÓ */}
                {selectedRequest.extension && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 dark:border-amber-500/30 dark:bg-amber-950/20">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <span>🔄</span> Yêu cầu gia hạn mượn
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        selectedRequest.extension.status === 'PENDING'
                          ? 'bg-amber-200 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                          : selectedRequest.extension.status === 'APPROVED'
                          ? 'bg-emerald-200 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-red-200 text-red-900 dark:bg-red-500/20 dark:text-red-300'
                      }`}>
                        {selectedRequest.extension.status === 'PENDING' ? 'Đang chờ duyệt' : selectedRequest.extension.status === 'APPROVED' ? 'Đã duyệt' : 'Từ chối'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs text-amber-900 dark:text-amber-200">
                      <div>Thời gian đề xuất: <strong className="font-mono">{fmtDateTime(selectedRequest.extension.requested_to_time)}</strong></div>
                      <div>Lý do: <em>"{selectedRequest.extension.reason}"</em></div>
                      {selectedRequest.extension.rejection_reason && (
                        <div className="text-red-600 dark:text-red-400 mt-1">Lý do từ chối: {selectedRequest.extension.rejection_reason}</div>
                      )}
                    </div>

                    {/* NÚT DUYỆT GIA HẠN DÀNH CHO LEADER */}
                    {isManager && selectedRequest.extension.status === 'PENDING' && (
                      <div className="mt-3 pt-2 border-t border-amber-200 dark:border-amber-500/20">
                        {rejectingExtension ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              placeholder="Nhập lý do từ chối gia hạn…"
                              value={rejectionReason}
                              onChange={(e) => setRejectionReason(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-red-500 dark:border-white/[0.12] dark:bg-slate-800 dark:text-white"
                            />
                            <div className="flex gap-2 justify-end">
                              <button
                                type="button"
                                onClick={() => setRejectingExtension(false)}
                                className="rounded-lg px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200 dark:text-slate-300"
                              >
                                Huỷ
                              </button>
                              <button
                                type="button"
                                disabled={decidingExtension || !rejectionReason.trim()}
                                title={!rejectionReason.trim() ? 'Nhập lý do từ chối trước' : undefined}
                                onClick={() => handleDecideExtension(selectedRequest, 'REJECTED')}
                                className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                              >
                                {decidingExtension ? 'Đang gửi…' : 'Xác nhận từ chối'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={decidingExtension}
                              onClick={() => handleDecideExtension(selectedRequest, 'APPROVED')}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {decidingExtension ? 'Đang duyệt…' : '✓ Duyệt gia hạn'}
                            </button>
                            <button
                              type="button"
                              disabled={decidingExtension}
                              onClick={() => setRejectingExtension(true)}
                              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-transparent"
                            >
                              ✕ Từ chối gia hạn
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* KẾT QUẢ NHẬN TRẢ TỪNG MÁY: tình trạng và ghi chú kho */}
                {selectedRequest.returns && selectedRequest.returns.some((r) => r.lines.length > 0) && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/20 dark:bg-emerald-950/20">
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <span>📦</span> Kết quả nhận trả
                    </span>
                    <div className="space-y-1.5">
                      {selectedRequest.returns.flatMap((ret) =>
                        ret.lines.map((line) => (
                          <div
                            key={`${ret.returned_at}-${line.asset.asset_code}`}
                            className="rounded-lg border border-emerald-100 bg-white/90 p-2 text-xs dark:border-emerald-500/20 dark:bg-slate-900/80"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">{line.asset.asset_code}</span>
                              <span className="text-slate-500">{fmtDateTime(ret.returned_at)}</span>
                              <span className="text-slate-600 dark:text-slate-300">
                                {conditionLabel(line.condition_before).label} → {conditionLabel(line.condition_after).label} ·{' '}
                                {statusLabel(line.resulting_status).label}
                              </span>
                            </div>
                            {line.note && <p className="mt-0.5 break-words text-slate-600 dark:text-slate-300">📝 {line.note}</p>}
                          </div>
                        )),
                      )}
                    </div>
                  </div>
                )}

                {/* DANH SÁCH SỰ CỐ ĐÃ GHI NHẬN NẾU CÓ */}
                {selectedRequest.incidents && selectedRequest.incidents.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 dark:border-red-500/20 dark:bg-red-950/20">
                    <span className="font-bold text-xs text-red-800 dark:text-red-300 flex items-center gap-1.5 mb-2">
                      <span>⚠️</span> Sự cố đã báo cáo ({selectedRequest.incidents.length})
                    </span>
                    <div className="space-y-2">
                      {selectedRequest.incidents.map((inc) => (
                        <div key={inc.id} className="rounded-lg border border-red-100 bg-white/90 p-2 text-xs dark:border-red-500/20 dark:bg-slate-900/80">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-red-900 dark:text-red-200">{incidentKindLabel(inc.kind)}</strong>
                            <span className="flex items-center gap-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                                {INCIDENT_STATUS_LABEL[inc.status] ?? inc.status}
                              </span>
                              <span className="font-mono text-[10px] font-semibold text-red-600">{inc.asset.asset_code}</span>
                            </span>
                          </div>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">{inc.description}</p>
                          {inc.resolution_note && (
                            <p className="mt-0.5 text-emerald-700 dark:text-emerald-300">Xử lý: {inc.resolution_note}</p>
                          )}
                          {isManager && !isIncidentClosed(inc.status) && (
                            <button
                              type="button"
                              onClick={() => setResolvingIncident(inc)}
                              className="mt-1.5 rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:border-red-500/30 dark:text-red-300"
                            >
                              Xử lý sự cố
                            </button>
                          )}
                          {inc.photos.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {inc.photos.map((src) => (
                                <a key={src} href={photoSrc(src)} target="_blank" rel="noreferrer">
                                  <img src={photoSrc(src)} alt="Ảnh sự cố" className="h-12 w-12 rounded object-cover" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* NÚT THAO TÁC NHẬN TRẢ, SỰ CỐ & GIA HẠN KHI ĐANG MƯỢN */}
              {HOLDING_STATUSES.includes(selectedRequest.status) && (
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.08]">
                  {isManager && (
                    <Link
                      href={`/dashboard/equipment/returns?request=${encodeURIComponent(selectedRequest.id)}`}
                      className="flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-colors"
                    >
                      <span>📦</span> Nhận trả ngay →
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const req = selectedRequest;
                      setSelectedRequest(null);
                      setIncidentModalRequest(req);
                    }}
                    className="flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  >
                    <span>⚠️</span> Báo sự cố máy
                  </button>
                  <button
                    type="button"
                    disabled={isExtensionPending(selectedRequest)}
                    title={isExtensionPending(selectedRequest) ? 'Đang có một yêu cầu gia hạn chờ duyệt' : undefined}
                    onClick={() => {
                      const req = selectedRequest;
                      setSelectedRequest(null);
                      setExtensionModalRequest(req);
                    }}
                    className="flex items-center gap-1 rounded-xl border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300"
                  >
                    <span>🔄</span> {isExtensionPending(selectedRequest) ? 'Đang chờ duyệt gia hạn' : 'Xin gia hạn mượn'}
                  </button>
                </div>
              )}

              {canCancelRequest(selectedRequest, {
                id: user?.id,
                isCatalogManager: isManager,
              }) && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    Không cần mượn nữa? Huỷ phiếu để nhả giữ chỗ ngay cho người khác. Phiếu đã huỷ
                    vẫn nằm trong nhật ký.
                  </p>
                  <button
                    onClick={() => setConfirmingCancel(selectedRequest)}
                    disabled={cancelling}
                    className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    {cancelling ? 'Đang huỷ…' : 'Huỷ phiếu này'}
                  </button>
                </div>
              )}

              {canDeleteRequest(selectedRequest, { isCatalogManager: isManager }) && (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-3 dark:border-red-500/20 dark:bg-red-500/10">
                  <p className="text-xs text-red-900 dark:text-red-200">
                    Không cần giữ phiếu này trong nhật ký? Xoá phiếu để ẩn khỏi danh sách và lịch
                    sử mượn — khác với Huỷ, phiếu đã xoá không còn hiện ở đâu nữa.
                  </p>
                  <button
                    onClick={() => setDeletingRequest(selectedRequest)}
                    className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    🗑️ Xoá phiếu này
                  </button>
                </div>
              )}

              {modalError && (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                  {modalError}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/dashboard/equipment/new-request?clone=${encodeURIComponent(selectedRequest.id)}`}
                    className="flex items-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300 transition-all"
                  >
                    <span>🔁</span> Mượn lại bộ này
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      const req = selectedRequest;
                      setSelectedRequest(null);
                      setPrintingRequest(req);
                    }}
                    className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition-all"
                  >
                    <span>🖨️</span>
                    In phiếu mượn
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRequest(null)}
                  className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-white/[0.08] dark:text-slate-200"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(confirmingCancel)}
          onClose={() => !cancelling && setConfirmingCancel(null)}
          onConfirm={() => confirmingCancel && cancel(confirmingCancel)}
          variant="danger"
          isLoading={cancelling}
          title={`Huỷ phiếu ${confirmingCancel?.request_code ?? ''}?`}
          description="Phiếu chuyển sang Đã huỷ và máy được nhả chỗ ngay cho người khác. Phiếu vẫn nằm trong nhật ký."
          confirmText={cancelling ? 'Đang huỷ…' : 'Huỷ phiếu'}
          cancelText="Giữ phiếu"
        />

        {/* XÁC NHẬN XOÁ PHIẾU — đặt sau modal chi tiết để nổi lên trên khi mở từ trong đó */}
        <ConfirmModal
          isOpen={Boolean(deletingRequest)}
          onClose={() => !deleting && setDeletingRequest(null)}
          onConfirm={confirmDelete}
          variant="danger"
          isLoading={deleting}
          title={`Xoá phiếu ${deletingRequest?.request_code ?? ''}?`}
          description={
            deletingRequest?.status === 'CLOSED'
              ? 'Phiếu và các lượt mượn của nó sẽ không còn hiện trong nhật ký và lịch sử mượn của máy. Biên bản giao/nhận vẫn được lưu trên hệ thống để đối chiếu khi cần.'
              : 'Phiếu sẽ không còn hiện trong nhật ký mượn. Dữ liệu vẫn được lưu trên hệ thống để đối chiếu khi cần.'
          }
          confirmText={deleting ? 'Đang xoá…' : 'Xoá phiếu'}
          cancelText="Giữ lại"
        />

        <ResolveIncidentModal
          incident={resolvingIncident}
          onClose={() => setResolvingIncident(null)}
          onResolved={() => {
            // Giữ chi tiết phiếu mở để xử lý tiếp sự cố khác, chỉ làm mới dữ liệu.
            const openId = selectedRequest?.id;
            setResolvingIncident(null);
            setNotice({ tone: 'ok', text: 'Đã cập nhật sự cố.' });
            if (openId) void fetchRequest(openId).then(setSelectedRequest).catch(() => undefined);
            load();
          }}
          onConflict={(message) => {
            const openId = selectedRequest?.id;
            setResolvingIncident(null);
            setNotice({ tone: 'error', text: message });
            if (openId) void fetchRequest(openId).then(setSelectedRequest).catch(() => undefined);
            load();
          }}
        />

        {/* MODAL BÁO CÁO SỰ CỐ */}
        {incidentModalRequest && (
          <IncidentReportModal
            open={Boolean(incidentModalRequest)}
            onClose={() => setIncidentModalRequest(null)}
            request={incidentModalRequest}
            onSuccess={() => {
              setNotice({ tone: 'ok', text: `Đã báo sự cố cho phiếu ${incidentModalRequest.request_code}.` });
              load();
            }}
          />
        )}

        {/* MODAL XIN GIA HẠN */}
        {extensionModalRequest && (
          <ExtensionRequestModal
            open={Boolean(extensionModalRequest)}
            onClose={() => setExtensionModalRequest(null)}
            request={extensionModalRequest}
            onSuccess={() => {
              setNotice({ tone: 'ok', text: `Đã gửi yêu cầu gia hạn phiếu ${extensionModalRequest.request_code}, chờ quản lý kho duyệt.` });
              load();
            }}
          />
        )}

        {/* MODAL IN PHIẾU BÀN GIAO TOÀN DIỆN */}
        {printingRequest && (
          <BorrowPrintModal
            open={Boolean(printingRequest)}
            onClose={() => setPrintingRequest(null)}
            request={printingRequest}
          />
        )}

        {/* MODAL QUÉT MÃ QR TẠO PHIẾU BẰNG ĐIỆN THOẠI */}
        {mobileQrOpen && (
          <MobileBorrowQRModal
            open={mobileQrOpen}
            onClose={() => setMobileQrOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

export default function BorrowHistoryLogPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Đang tải…</div>}>
      <BorrowHistoryLogPageInner />
    </Suspense>
  );
}
