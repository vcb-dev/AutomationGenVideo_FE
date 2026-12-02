'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Asset, fetchAssets, photoSrc } from '@/lib/equipment/api';
import { listCategories } from '@/lib/equipment/group-models';
import {
  CONDITION_OPTIONS,
  STATUS_GROUP_FILTER_OPTIONS,
  STATUS_OPTIONS,
  matchesStatusFilter,
} from '@/lib/equipment/status-label';
import { StatusPill } from '@/components/equipment/StatusPill';
import { ConditionDot } from '@/components/equipment/ConditionDot';
import dynamic from 'next/dynamic';
import { EquipmentAlertBanner } from '@/components/equipment/EquipmentAlertBanner';
import { canManageCatalog } from '@/lib/equipment/catalog-permissions';
import { useAuthStore } from '@/store/auth-store';
import FilterSelect from '@/app/dashboard/externalChannels/components/FilterSelect';
import { matchesFoldedSearch } from '@/lib/utils/fold-vietnamese';

// Hộp thoại chỉ tải JS khi người dùng mở.
const AddAssetDialog = dynamic(() => import('@/components/equipment/AddAssetDialog').then((m) => m.AddAssetDialog));
const EditAssetDialog = dynamic(() => import('@/components/equipment/EditAssetDialog').then((m) => m.EditAssetDialog));
const DeleteAssetDialog = dynamic(() => import('@/components/equipment/DeleteAssetDialog').then((m) => m.DeleteAssetDialog));
const ManageLocationsDialog = dynamic(() =>
  import('@/components/equipment/ManageLocationsDialog').then((m) => m.ManageLocationsDialog),
);
const ManageCatalogDialog = dynamic(() =>
  import('@/components/equipment/ManageCatalogDialog').then((m) => m.ManageCatalogDialog),
);
const MobileBorrowQRModal = dynamic(() =>
  import('@/components/equipment/MobileBorrowQRModal').then((m) => m.MobileBorrowQRModal),
);

/* Ba icon của cột Thao tác. Vẽ tay bằng SVG để không kéo thêm thư viện icon cho ba hình. */
const EyeIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const PencilIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const TrashIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18" />
    <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

const inputClass =
  'rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white';

function EquipmentTable() {
  const searchParams = useSearchParams();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);

  // Đi từ thẻ ở Tổng quan (#asset-table): cuộn thẳng tới bảng, không để khung cảnh báo che mất.
  useEffect(() => {
    if (!loading && window.location.hash === '#asset-table') {
      document.getElementById('asset-table')?.scrollIntoView({ block: 'start' });
    }
  }, [loading]);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const [managingLocations, setManagingLocations] = useState(false);
  const [managingCatalog, setManagingCatalog] = useState(false);
  const [mobileQrOpen, setMobileQrOpen] = useState(false);
  // Thêm, sửa, xoá chỉ hiện cho leader và admin — BE trả 403 cho những vai trò còn lại.
  // Nút Xem thì ai cũng thấy: đọc kho không cần quyền gì.
  // Phải truyền cả `team`: quyền quản lý kho giờ gắn với Team Media, thiếu tham số này thì
  // `isMediaTeam(undefined)` trả false và nút biến mất với chính leader hợp lệ.
  const user = useAuthStore((s) => s.user);
  const canAddAsset = canManageCatalog(user?.roles, user?.team);

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const urlStatus = searchParams?.get('status') ?? '';
  const [status, setStatus] = useState(urlStatus);
  const [condition, setCondition] = useState('');

  useEffect(() => {
    setStatus(urlStatus);
  }, [urlStatus]);

  const load = () => {
    setLoading(true);
    fetchAssets()
      .then(setAssets)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, []);

  const categories = useMemo(() => listCategories(assets), [assets]);

  const categoryOptions = useMemo(
    () => [
      { value: '', label: '📁 Mọi danh mục' },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories],
  );

  const statusFilterOptions = useMemo(
    () => [
      { value: '', label: '⚡ Mọi trạng thái' },
      ...STATUS_GROUP_FILTER_OPTIONS,
      ...STATUS_OPTIONS,
    ],
    [],
  );

  const conditionFilterOptions = useMemo(
    () => [
      { value: '', label: '🔍 Mọi tình trạng' },
      ...CONDITION_OPTIONS,
    ],
    [],
  );

  const rows = useMemo(() => {
    return assets.filter(
      (a) =>
        matchesFoldedSearch(query, [
          a.asset_code,
          a.model.name,
          a.serial_number,
          a.model.category?.name,
        ]) &&
        (!categoryId || a.model.category.id === categoryId) &&
        matchesStatusFilter(a.status, status) &&
        (!condition || a.condition === condition),
    );
  }, [assets, query, categoryId, status, condition]);

  return (
    <div className="mx-auto max-w-6xl pb-20 sm:pb-8">
      <header className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Danh sách kho thiết bị
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Quản lý máy ảnh, ống kính, đèn flash, phụ kiện và tình trạng mượn trả trong kho.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canAddAsset && (
            <>
              <button
                onClick={() => setAdding(true)}
                className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 active:scale-95 transition-all shrink-0"
              >
                <span>+</span> Thêm thiết bị
              </button>
              <button
                onClick={() => setManagingLocations(true)}
                title="Thêm, đổi tên, xoá tủ/kệ/ngăn trong kho"
                className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.05] shrink-0"
              >
                <span>+</span> Vị trí kho
              </button>
              <button
                onClick={() => setManagingCatalog(true)}
                title="Quản lý và xóa danh mục/model thiết bị (Chỉ Admin)"
                className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.05] shrink-0"
              >
                <span>⚙️</span> Danh mục / Model
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMobileQrOpen(true)}
            title="Quét QR bằng điện thoại để tạo phiếu và chụp ảnh trực tiếp"
            className="hidden sm:flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 active:scale-95 transition-all dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300 shrink-0"
          >
            <span>📱</span> Quét QR tạo phiếu
          </button>
          <Link
            href="/dashboard/equipment/borrow-history"
            className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] shrink-0"
          >
            <span>📋</span> {canManageCatalog(user?.roles, user?.team) ? 'Nhật ký mượn' : 'Phiếu mượn của tôi'}
          </Link>
          <Link
            href="/dashboard/equipment/new-request"
            className="flex items-center justify-center whitespace-nowrap rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-95 transition-all shrink-0"
          >
            + Tạo phiếu mượn
          </Link>
        </div>
      </header>

      {/* CẢNH BÁO QUÁ HẠN & SẮP ĐẾN HẠN TRẢ */}
      <EquipmentAlertBanner className="mb-4 sm:mb-6" />

      <div
        id="asset-table"
        className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03]"
      >
        {/* BỘ LỌC TÌM KIẾM */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 p-3.5 sm:p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-white/[0.06]">
          <input
            className={`${inputClass} w-full`}
            placeholder="🔍 Tìm mã, tên hoặc serial…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <FilterSelect
            value={categoryId}
            onChange={setCategoryId}
            options={categoryOptions}
            placeholder="📁 Mọi danh mục"
            className="w-full"
            triggerClassName="w-full h-[42px] rounded-xl [&_span]:max-w-none"
          />
          <FilterSelect
            value={status}
            onChange={setStatus}
            options={statusFilterOptions}
            placeholder="⚡ Mọi trạng thái"
            className="w-full"
            triggerClassName="w-full h-[42px] rounded-xl [&_span]:max-w-none"
          />
          <FilterSelect
            value={condition}
            onChange={setCondition}
            options={conditionFilterOptions}
            placeholder="🔍 Mọi tình trạng"
            className="w-full"
            triggerClassName="w-full h-[42px] rounded-xl [&_span]:max-w-none"
          />
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-500">
            <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent mb-2" />
            <p className="text-sm">Đang tải danh sách kho…</p>
          </div>
        ) : failed ? (
          <p className="p-8 text-center text-red-600 dark:text-red-400">
            Không đọc được kho thiết bị. Kiểm tra kết nối tới máy chủ rồi tải lại trang.
          </p>
        ) : (
          <>
            {/* GIAO DIỆN MOBILE: DẠNG THẺ (CARD VIEW) */}
            <div className="divide-y divide-slate-100 sm:hidden dark:divide-white/[0.06]">
              {rows.map((a) => (
                <div key={a.id} className="flex items-start gap-3.5 p-4">
                  {a.photos?.[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoSrc(a.photos[0].url)}
                      alt={a.model.name}
                      loading="lazy"
                      decoding="async"
                      className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover shadow-sm dark:border-white/[0.08]"
                    />
                  ) : (
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400 dark:border-white/[0.12]">
                      📷
                    </span>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sm text-blue-600 dark:text-blue-400">
                        {a.asset_code}
                      </span>
                      <StatusPill status={a.status} />
                    </div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white line-clamp-2 break-words">
                      {a.model.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                        {a.model.category.name}
                      </span>
                      <span className="font-mono">SN: {a.serial_number}</span>
                    </div>
                    <div className="flex items-center justify-between pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <ConditionDot condition={a.condition} />
                      <span>{a.location?.name ?? 'Chưa xếp chỗ'}</span>
                    </div>
                    {/* Thao tác thành nút riêng, không bấm cả thẻ nữa — cùng một luật với bảng. */}
                    <div className="flex items-center gap-1 pt-1.5">
                      <Link
                        href={`/dashboard/equipment/assets/${encodeURIComponent(a.asset_code)}`}
                        prefetch={false}
                        aria-label={`Xem chi tiết ${a.asset_code}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 active:bg-blue-50 active:text-blue-600 dark:border-white/[0.1] dark:text-slate-400"
                      >
                        <EyeIcon />
                      </Link>
                      {canAddAsset && (
                        <>
                          <button
                            onClick={() => setEditing(a)}
                            aria-label={`Sửa ${a.asset_code}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 active:bg-amber-50 active:text-amber-600 dark:border-white/[0.1] dark:text-slate-400"
                          >
                            <PencilIcon />
                          </button>
                          <button
                            onClick={() => setDeleting(a)}
                            aria-label={`Xoá ${a.asset_code}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 active:bg-red-50 active:text-red-600 dark:border-white/[0.1] dark:text-slate-400"
                          >
                            <TrashIcon />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {rows.length === 0 && (
                <div className="p-12 text-center text-slate-500">
                  {assets.length === 0 ? 'Kho chưa có thiết bị nào.' : 'Không có thiết bị nào khớp bộ lọc.'}
                </div>
              )}
            </div>

            {/* GIAO DIỆN DESKTOP: DẠNG BẢNG (TABLE VIEW) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.03]">
                    <th className="px-4 py-3 font-semibold">Mã</th>
                    <th className="px-4 py-3 font-semibold">Ảnh</th>
                    <th className="px-4 py-3 font-semibold">Tên thiết bị</th>
                    <th className="px-4 py-3 font-semibold">Danh mục</th>
                    <th className="px-4 py-3 font-semibold">Tình trạng</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái</th>
                    <th className="px-4 py-3 font-semibold">Vị trí</th>
                    <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr
                      key={a.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50/70 dark:border-white/[0.05] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      {/* Mã là chữ thường, không bấm được: xem đã có nút riêng ở cột Thao tác. */}
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                        {a.asset_code}
                      </td>
                      <td className="px-4 py-3">
                        {a.photos?.[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photoSrc(a.photos[0].url)}
                            alt={a.model.name}
                            loading="lazy"
                            decoding="async"
                            className="h-10 w-10 rounded-lg border border-slate-200 object-cover shadow-sm dark:border-white/[0.08]"
                          />
                        ) : (
                          <span className="grid h-10 w-10 place-items-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-400 dark:border-white/[0.12]">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="block line-clamp-2 break-words font-semibold text-slate-900 dark:text-white">
                          {a.model.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-xs text-slate-400">
                          {a.serial_number}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 font-medium">
                        {a.model.category.name}
                      </td>
                      <td className="px-4 py-3">
                        <ConditionDot condition={a.condition} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={a.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                        {a.location?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/dashboard/equipment/assets/${encodeURIComponent(a.asset_code)}`}
                            prefetch={false}
                            title={`Xem chi tiết ${a.asset_code}`}
                            aria-label={`Xem chi tiết ${a.asset_code}`}
                            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-blue-500/10 dark:hover:text-blue-400 transition-colors"
                          >
                            <EyeIcon />
                          </Link>
                          {canAddAsset && (
                            <>
                              <button
                                onClick={() => setEditing(a)}
                                title={`Sửa ${a.asset_code}`}
                                aria-label={`Sửa ${a.asset_code}`}
                                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-amber-500/10 dark:hover:text-amber-400 transition-colors"
                              >
                                <PencilIcon />
                              </button>
                              <button
                                onClick={() => setDeleting(a)}
                                title={`Xoá ${a.asset_code}`}
                                aria-label={`Xoá ${a.asset_code}`}
                                className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-colors"
                              >
                                <TrashIcon />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                        {assets.length === 0
                          ? 'Kho chưa có thiết bị nào.'
                          : 'Không có thiết bị nào khớp bộ lọc.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {adding && <AddAssetDialog onClose={() => setAdding(false)} onCreated={load} />}
      {editing && (
        <EditAssetDialog
          asset={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {managingLocations && (
        // Đổi tên hay xoá vị trí làm cột Vị trí của bảng lệch ngay, nên nạp lại kho khi đóng.
        <ManageLocationsDialog onClose={() => setManagingLocations(false)} onChanged={load} />
      )}
      {managingCatalog && (
        <ManageCatalogDialog onClose={() => setManagingCatalog(false)} onChanged={load} />
      )}
      {deleting && (
        <DeleteAssetDialog
          asset={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            load();
          }}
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
  );
}

export default function EquipmentPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Đang tải…</p>}>
      <EquipmentTable />
    </Suspense>
  );
}
