'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { IncidentResolution, RequestIncidentItem, resolveIncident } from '@/lib/equipment/request-api';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import {
  INCIDENT_RESOLUTION_OPTIONS,
  buildIncidentResolutionPayload,
  incidentResolutionRequiresNote,
  validateIncidentResolution,
} from '@/lib/equipment/incident-resolution';
import { useEquipmentModal } from '@/lib/equipment/use-equipment-modal';

interface ResolveIncidentModalProps {
  incident: RequestIncidentItem | null;
  onClose: () => void;
  onResolved: (updated: RequestIncidentItem) => void;
  /** Người khác vừa đóng sự cố: đóng hộp và cho trang làm mới, kèm câu báo của BE. */
  onConflict?: (message: string) => void;
}

/** Quản lý kho chuyển trạng thái sự cố; đóng thì bắt buộc ghi cách xử lý. */
export function ResolveIncidentModal({ incident, onClose, onResolved, onConflict }: ResolveIncidentModalProps) {
  const [status, setStatus] = useState<IncidentResolution>('RESOLVED');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!incident) return;
    setStatus('RESOLVED');
    setNote('');
    setError('');
  }, [incident]);

  const close = useCallback(() => {
    if (busyRef.current) return;
    setNote('');
    setError('');
    setStatus('RESOLVED');
    onClose();
  }, [onClose]);

  const { onBackdropClick } = useEquipmentModal({
    open: Boolean(incident),
    busy: saving,
    dirty: note.trim() !== '',
    allowBackdropClose: false,
    onClose: close,
  });

  if (!incident) return null;
  const needsNote = incidentResolutionRequiresNote(status);

  const submit = async () => {
    if (busyRef.current) return;
    const problem = validateIncidentResolution(status, note);
    if (problem) {
      setError(problem);
      return;
    }
    busyRef.current = true;
    setSaving(true);
    setError('');
    try {
      const updated = await resolveIncident(
        incident.id,
        buildIncidentResolutionPayload(status, note),
      );
      setNote('');
      setStatus('RESOLVED');
      onResolved(updated);
    } catch (e) {
      const message = apiErrorMessage(e, 'Không cập nhật được sự cố.');
      if ((e as { response?: { status?: number } })?.response?.status === 409 && onConflict) {
        setNote('');
        onConflict(message);
        return;
      }
      setError(message);
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={onBackdropClick}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-white/[0.1] dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Xử lý sự cố · {incident.asset.asset_code}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{incident.description}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={close}
            aria-label="Đóng"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {INCIDENT_RESOLUTION_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setStatus(o.value)}
              className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                status === o.value
                  ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300'
                  : 'border-slate-300 text-slate-600 dark:border-white/[0.12] dark:text-slate-300'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        <textarea
          className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white"
          rows={3}
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={needsNote ? 'Cách xử lý (bắt buộc)' : 'Ghi chú (không bắt buộc)'}
        />

        {error && <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={close}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.12] dark:text-slate-300"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            {saving ? 'Đang lưu…' : 'Lưu kết quả'}
          </button>
        </div>
      </div>
    </div>
  );
}
