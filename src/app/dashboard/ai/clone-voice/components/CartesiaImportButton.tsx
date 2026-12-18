'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { DownloadCloud, Loader2, RefreshCw } from 'lucide-react';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { importCartesiaVoices, listCartesiaAccountVoices } from '@/lib/api/voice-tts';
import {
    cartesiaLanguageName,
    importBlockReason,
    importResultMessage,
    isImportable,
    sortAccountVoices,
    type CartesiaAccountVoice,
} from '@/lib/voice/cartesia-import';

function errorText(e: any, fallback: string): string {
    const data = e?.response?.data;
    return data?.message || data?.error || e?.message || fallback;
}

/**
 * Admin nhập giọng có sẵn trong tài khoản Cartesia (tạo thẳng trên trang Cartesia) vào app.
 * Không clone lại → không tốn credit Cartesia, không trừ lượt tạo voice.
 */
export function CartesiaImportButton({ onImported }: { onImported: () => void }) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [voices, setVoices] = useState<CartesiaAccountVoice[]>([]);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [gender, setGender] = useState<'male' | 'female'>('male');
    const [importing, setImporting] = useState(false);

    const load = async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const data = await listCartesiaAccountVoices();
            const list = sortAccountVoices(Array.isArray(data?.voices) ? data.voices : []);
            setVoices(list);
            // Mặc định chọn sẵn mọi giọng nhập được
            setSelected(new Set(list.filter(isImportable).map((v) => v.voice_id)));
        } catch (e: any) {
            setVoices([]);
            setSelected(new Set());
            setLoadError(errorText(e, 'Không lấy được danh sách giọng Cartesia'));
        } finally {
            setLoading(false);
        }
    };

    const openModal = () => {
        setOpen(true);
        load();
    };

    const toggle = (id: string) => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const importable = voices.filter(isImportable);
    const allChecked = importable.length > 0 && importable.every((v) => selected.has(v.voice_id));

    const confirm = async () => {
        if (importing || loading) return;
        const ids = importable.filter((v) => selected.has(v.voice_id)).map((v) => v.voice_id);
        if (ids.length === 0) {
            toast.error('Chưa chọn giọng nào để nhập');
            return;
        }
        setImporting(true);
        try {
            const result = await importCartesiaVoices(ids, gender);
            const msg = importResultMessage(result);
            if (msg.ok) toast.success(msg.text, { duration: 6000 });
            else toast.error(msg.text, { duration: 8000 });
            if (msg.ok) {
                onImported();
                setOpen(false);
            } else {
                load();
            }
        } catch (e: any) {
            toast.error(errorText(e, 'Không nhập được giọng Cartesia'));
        } finally {
            setImporting(false);
        }
    };

    const selectedCount = importable.filter((v) => selected.has(v.voice_id)).length;

    return (
        <>
            <button
                type="button"
                onClick={openModal}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-violet-300 bg-violet-50/60 text-violet-700 text-xs font-semibold hover:bg-violet-100 transition-colors"
                title="Giọng tạo thẳng trên trang Cartesia chưa có trong app — nhập vào để mọi người dùng chọn được"
            >
                <DownloadCloud className="w-3.5 h-3.5" />
                Nhập giọng có sẵn từ Cartesia
            </button>

            <ConfirmModal
                isOpen={open}
                onClose={() => { if (!importing) setOpen(false); }}
                onConfirm={confirm}
                title="Nhập giọng có sẵn từ Cartesia"
                variant="primary"
                icon={<DownloadCloud className="w-5 h-5" />}
                confirmText={selectedCount > 0 ? `Nhập ${selectedCount} giọng` : 'Nhập giọng'}
                cancelText="Đóng"
                isLoading={importing}
                description={
                    <div className="space-y-3 text-xs text-gray-600">
                        <p>
                            Giọng tạo thẳng trên trang Cartesia chưa có trong app. Chọn giọng để nhập — không clone lại,
                            không tốn credit, không trừ lượt tạo voice.
                        </p>

                        {loading ? (
                            <div className="flex items-center gap-2 py-6 justify-center text-gray-500">
                                <Loader2 className="w-4 h-4 animate-spin" /> Đang đọc danh sách giọng Cartesia...
                            </div>
                        ) : loadError ? (
                            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700 space-y-2">
                                <p>{loadError}</p>
                                <button type="button" onClick={load} className="inline-flex items-center gap-1 font-semibold hover:underline">
                                    <RefreshCw className="w-3 h-3" /> Thử lại
                                </button>
                            </div>
                        ) : voices.length === 0 ? (
                            <p className="rounded-xl bg-gray-50 p-3 text-center text-gray-500">
                                Tài khoản Cartesia chưa có giọng nào của riêng công ty.
                            </p>
                        ) : (
                            <>
                                <div className="flex items-center justify-between">
                                    <label className={`flex items-center gap-2 font-medium ${importable.length ? 'cursor-pointer' : 'opacity-50'}`}>
                                        <input
                                            type="checkbox"
                                            checked={allChecked}
                                            disabled={importable.length === 0}
                                            onChange={() => setSelected(allChecked ? new Set() : new Set(importable.map((v) => v.voice_id)))}
                                            className="accent-violet-600"
                                        />
                                        Chọn tất cả ({importable.length})
                                    </label>
                                    <span className="text-gray-400">{voices.length} giọng trong tài khoản</span>
                                </div>
                                <ul className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                                    {voices.map((v) => {
                                        const reason = importBlockReason(v);
                                        const lang = cartesiaLanguageName(v.language);
                                        return (
                                            <li key={v.voice_id}>
                                                <label
                                                    className={`flex items-start gap-2 rounded-xl border px-3 py-2 ${reason
                                                        ? 'border-gray-100 bg-gray-50 opacity-70 cursor-not-allowed'
                                                        : selected.has(v.voice_id)
                                                            ? 'border-violet-300 bg-violet-50 cursor-pointer'
                                                            : 'border-gray-200 bg-white cursor-pointer hover:bg-gray-50'}`}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        className="mt-0.5 accent-violet-600"
                                                        disabled={Boolean(reason)}
                                                        checked={!reason && selected.has(v.voice_id)}
                                                        onChange={() => toggle(v.voice_id)}
                                                    />
                                                    <span className="min-w-0">
                                                        <span className="block font-semibold text-gray-800 truncate" title={v.name}>{v.name}</span>
                                                        <span className="block text-[11px] text-gray-500">
                                                            {lang ?? 'Chưa rõ ngôn ngữ'}
                                                            {reason && <span className="text-amber-700"> · {reason}</span>}
                                                        </span>
                                                    </span>
                                                </label>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <div>
                                    <p className="font-medium text-gray-700 mb-1.5">Giới tính giọng (áp dụng cho các giọng đang chọn)</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {(['male', 'female'] as const).map((g) => (
                                            <button
                                                key={g}
                                                type="button"
                                                onClick={() => setGender(g)}
                                                aria-pressed={gender === g}
                                                className={`py-1.5 rounded-lg border font-semibold transition-colors ${gender === g
                                                    ? 'border-violet-400 bg-violet-50 text-violet-700'
                                                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                            >
                                                {g === 'male' ? 'Nam (Male)' : 'Nữ (Female)'}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                }
            />
        </>
    );
}
