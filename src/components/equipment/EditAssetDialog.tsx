'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Asset,
  EquipmentModel,
  StorageLocation,
  createLocation,
  fetchLocations,
  fetchModels,
  updateAsset,
} from '@/lib/equipment/api';
import {
  AssetEditForm,
  buildUpdatePayload,
  syncConditionForStatusChange,
} from '@/lib/equipment/asset-edit';
import { manualStatusOptionsFor, statusDoorHints } from '@/lib/equipment/manual-status';
import { conditionOptionsFor } from '@/lib/equipment/status-label';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { affectedRequestsNotice } from '@/lib/equipment/inspection';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';
import toast from 'react-hot-toast';

const NEW_LOCATION = '__new_location__';

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white';
const labelClass = 'text-sm font-semibold text-slate-900 dark:text-white';
const hintClass = 'mt-0.5 block text-xs text-slate-500 dark:text-slate-400';

interface EditAssetDialogProps {
  asset: Asset;
  onClose: () => void;
  onSaved: () => void;
}

/** Sửa thông tin thiết bị trong kho (mã tài sản và QR giữ nguyên). */
export function EditAssetDialog({ asset, onClose, onSaved }: EditAssetDialogProps) {
  const [models, setModels] = useState<EquipmentModel[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [newLocationName, setNewLocationName] = useState('');

  // Tách state % độ mới riêng để không bao giờ ghi đè mất ô Ghi chú bên dưới
  // Độ mới không lưu ở máy nên để trống, chỉ ghi vào nhật ký khi người dùng tự nhập.
  const [conditionPercent, setConditionPercent] = useState<string>('');
  const [conditionPercentTouched, setConditionPercentTouched] = useState(false);
  // Ô number trả chuỗi rỗng khi gõ chữ (vd "e"): phải đọc validity mới biết người dùng có nhập sai.
  const [conditionPercentBad, setConditionPercentBad] = useState(false);
  const conditionPercentRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<AssetEditForm>({
    modelId: asset.model.id,
    serialNumber: asset.serial_number,
    locationId: asset.location?.id ?? '',
    condition: asset.condition,
    status: asset.status,
    note: '',
  });

  const { onBackdropClick } = useEquipmentModal({
    open: true,
    busy: saving,
    dirty: form.note.trim() !== '' || conditionPercentTouched || form.condition !== asset.condition || form.status !== asset.status,
    allowBackdropClose: false,
    onClose,
  });

  useEffect(() => {
    fetchModels().then(setModels).catch(() => setModels([]));
    fetchLocations().then(setLocations).catch(() => setLocations([]));
  }, []);

  const set = <K extends keyof AssetEditForm>(key: K, value: AssetEditForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const isCreatingLocation = form.locationId === NEW_LOCATION;

  const conditionChoices = conditionOptionsFor(form.condition || asset.condition);

  const save = async () => {
    if (busyRef.current) return;

    if (isCreatingLocation && !newLocationName.trim()) {
      setError('Nhập tên vị trí kho mới trước khi lưu.');
      return;
    }

    if (form.status === 'AVAILABLE' && !['GOOD', 'USED'].includes(form.condition)) {
      setError(
        asset.status === 'AVAILABLE'
          ? 'Máy đang Sẵn sàng chỉ nhận tình trạng Tốt hoặc Đã qua sử dụng. Máy cần kiểm tra thì chọn trạng thái "Chờ kiểm tra" ở ô Trạng thái bên dưới.'
          : 'Máy Sẵn sàng phải ở tình trạng Tốt hoặc Đã qua sử dụng.',
      );
      return;
    }
    // Gõ chữ vào ô trống (vd "e") thì giá trị vẫn rỗng và onChange không chạy: đọc thẳng validity.
    if (conditionPercentBad || conditionPercentRef.current?.validity.badInput) {
      setError('Độ mới phải là số nguyên từ 1 đến 100.');
      return;
    }
    if (conditionPercentTouched && conditionPercent) {
      const percent = Number(conditionPercent);
      if (!Number.isInteger(percent) || percent < 1 || percent > 100) {
        setError('Độ mới phải là số nguyên từ 1 đến 100.');
        return;
      }
    }

    busyRef.current = true;
    setSaving(true);
    setError('');

    try {
      let formToSave: AssetEditForm = {
        ...form,
        conditionPercent: conditionPercent ? Number(conditionPercent) : null,
        conditionPercentTouched,
      };

      if (isCreatingLocation) {
        try {
          const created = await createLocation({ name: newLocationName.trim() });
          formToSave = { ...formToSave, locationId: created.id };
          setForm((prev) => ({ ...prev, locationId: created.id }));
          setNewLocationName('');
        } catch (e) {
          setError(apiErrorMessage(e, 'Không tạo được vị trí kho.'));
          return;
        }
      }

      const payload = buildUpdatePayload(asset, formToSave);
      if (Object.keys(payload).length === 0) {
        onClose();
        return;
      }

      // Kèm trạng thái lúc mở form: máy vừa đổi trạng thái do người khác thì BE trả 409 thay vì ghi đè.
      const updated = await updateAsset(asset.asset_code, {
        ...payload,
        expectedStatus: asset.status,
      });
      const notice = affectedRequestsNotice(updated).trim();
      if (notice) toast(notice, { icon: '⚠️', duration: 8000 });
      else toast.success(`Đã lưu thay đổi thiết bị ${asset.asset_code}.`);
      onSaved();
    } catch (e) {
      setError(apiErrorMessage(e, 'Không lưu được. Kiểm tra kết nối rồi thử lại.'));
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onBackdropClick}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Sửa thiết bị</h2>
            <p className={hintClass}>
              Mã <span className="font-mono font-semibold">{asset.asset_code}</span> và mã QR không
              sửa được — hai thứ đó dán trên thân máy.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Đóng"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
          >
            ✕
          </button>
        </header>

        <div className="space-y-3.5">
          <div>
            <label className={labelClass} htmlFor="edit-model">
              Model
            </label>
            <select
              id="edit-model"
              className={inputClass}
              value={form.modelId}
              onChange={(e) => set('modelId', e.target.value)}
            >
              {models.length === 0 && (
                <option value={asset.model.id}>{asset.model.name}</option>
              )}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.category?.name ? `${m.name} · ${m.category.name}` : m.name}
                </option>
              ))}
            </select>
            {(() => {
              const currentM =
                models.find((m) => m.id === form.modelId) || (asset.model as (typeof models)[0]);
              if (!currentM?.accessories || currentM.accessories.length === 0) return null;
              return (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 p-2 text-xs text-slate-600 dark:bg-white/[0.04] dark:text-slate-300">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    🎁 Phụ kiện chuẩn:
                  </span>
                  {currentM.accessories.map((acc, idx) => (
                    <span
                      key={acc.id || idx}
                      className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 shadow-xs dark:border-white/[0.08] dark:bg-slate-800 dark:text-slate-200"
                    >
                      ✓ {acc.name}
                      {acc.is_required === false && (
                        <span className="ml-1 text-[10px] text-slate-400">(không bắt buộc)</span>
                      )}
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-serial">
              Số serial
            </label>
            <input
              id="edit-serial"
              className={`${inputClass} font-mono`}
              value={form.serialNumber}
              maxLength={100}
              onChange={(e) => set('serialNumber', e.target.value)}
            />
            <span className={hintClass}>Duy nhất toàn hệ thống — trùng với máy khác sẽ bị chặn.</span>
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-location">
              Vị trí lưu kho
            </label>
            <select
              id="edit-location"
              className={inputClass}
              value={form.locationId}
              onChange={(e) => set('locationId', e.target.value)}
            >
              <option value="">Chưa xếp chỗ</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value={NEW_LOCATION}>+ Thêm vị trí kho mới…</option>
            </select>
            {isCreatingLocation && (
              <input
                className={`${inputClass} mt-2`}
                placeholder="Tên vị trí: Kệ A-05, Tủ D-02, Xưởng sửa…"
                value={newLocationName}
                maxLength={100}
                onChange={(e) => setNewLocationName(e.target.value)}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="edit-condition">
                Tình trạng
              </label>
              <select
                id="edit-condition"
                className={inputClass}
                value={form.condition}
                onChange={(e) => set('condition', e.target.value)}
              >
                {conditionChoices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass} htmlFor="edit-condition-percent">
                Độ mới (%){' '}
                <span className="font-normal normal-case text-slate-400">
                  · chỉ ghi vào nhật ký
                </span>
              </label>
              <div className="relative">
                <input
                  id="edit-condition-percent"
                  ref={conditionPercentRef}
                  type="number"
                  min="1"
                  max="100"
                  className={`${inputClass} pr-8 font-mono font-semibold`}
                  value={conditionPercent}
                  onChange={(e) => {
                    setConditionPercent(e.target.value);
                    setConditionPercentBad(e.target.validity.badInput);
                    setConditionPercentTouched(true);
                  }}
                  placeholder="Bỏ trống nếu không đánh giá"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  %
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-status">
              Trạng thái
            </label>
            <select
              id="edit-status"
              className={inputClass}
              value={form.status}
              onChange={(e) => {
                const nextStatus = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  status: nextStatus,
                  condition: syncConditionForStatusChange(
                    nextStatus,
                    prev.condition,
                    asset.condition,
                  ),
                }));
              }}
            >
              {manualStatusOptionsFor(asset.status).map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <span className={hintClass}>
              {asset.status === 'ON_LOAN'
                ? 'Máy đang ở ngoài — chỉ đánh dấu Mất được. Trầy, thiếu phụ kiện hay hỏng thì ghi lúc nhận trả.'
                : `Chọn trạng thái phù hợp cho máy (${manualStatusOptionsFor(asset.status)
                    .map((option) => option.label)
                    .join(', ')}).`}
            </span>
            {asset.status === 'ON_LOAN' && form.status === 'LOST' && (
              <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
                Lưu sẽ mở sự cố Mất máy quy cho người đang mượn và nhả chỗ máy này khỏi các phiếu
                sắp tới.
              </p>
            )}
          </div>

          <div>
            <label className={labelClass} htmlFor="edit-note">
              Ghi chú
            </label>
            <input
              id="edit-note"
              className={inputClass}
              placeholder="Vì sao sửa — vào thẳng nhật ký vòng đời"
              value={form.note}
              maxLength={1000}
              onChange={(e) => set('note', e.target.value)}
            />
          </div>

          <details className="rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-white/[0.04]">
            <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">
              Không thấy trạng thái cần chọn?
            </summary>
            <ul className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              {statusDoorHints().map((hint) => (
                <li key={hint}>• {hint}</li>
              ))}
            </ul>
          </details>

          {error && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-400">
              {error}
            </p>
          )}
        </div>

        <footer className="mt-5 flex gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.05]"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </footer>
      </div>
    </div>
  );
}
