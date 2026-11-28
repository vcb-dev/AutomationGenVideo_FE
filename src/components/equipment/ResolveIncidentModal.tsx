'use client';

import { useState } from 'react';
import { IncidentResolution, RequestIncidentItem, resolveIncident } from '@/lib/equipment/request-api';
import { apiErrorMessage } from '@/lib/equipment/api-error';

interface ResolveIncidentModalProps {
  incident: RequestIncidentItem | null;
  onClose: () => void;
  onResolved: (updated: RequestIncidentItem) => void;
}

const OPTIONS: { value: IncidentResolution; label: string }[] = [
  { value: 'UNDER_REVIEW', label: 'Đang xem xét' },
  { value: 'RESOLVED', label: 'Đã xử lý' },
  { value: 'WRITTEN_OFF', label: 'Cho qua' },
];

/** Quản lý kho chuyển trạng thái sự cố; đóng thì bắt buộc ghi cách xử lý. */
export function ResolveIncidentModal({ incident, onClose, onResolved }: ResolveIncidentModalProps) {
  const [status, setStatus] = useState<IncidentResolution>('RESOLVED');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!incident) return null;
  const needsNote = status !== 'UNDER_REVIEW';

  const close = () => {
    setNote('');
    setError('');
    setStatus('RESOLVED');
    onClose();
  };

  const submit = async () => {
    if (needsNote && !note.trim()) {
      setError('Ghi cách xử lý trước khi đóng sự cố.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const updated = await resolveIncident(incident.id, { status, note: note.trim() || undefined });
      setNote('');
      setStatus('RESOLVED');
      onResolved(updated);
    } catch (e) {
      setError(apiErrorMessage(e, 'Không cập nhật được sự cố.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Xử lý sự cố · {incident.asset.asset_code}
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{incident.description}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setStatus(o.value)}
              className={`rounded-lg border px-2 py-2 text-xs font-semibold ${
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
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={needsNote ? 'Cách xử lý (bắt buộc)' : 'Ghi chú (không bắt buộc)'}
        />
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 dark:border-white/[0.12] dark:text-slate-300"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </div>
    </div>
  );
}
