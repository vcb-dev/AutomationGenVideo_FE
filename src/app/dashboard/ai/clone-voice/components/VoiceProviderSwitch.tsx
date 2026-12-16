'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { updateVoiceProvider, type VoiceProviderStatus } from '@/lib/api/voice-tts';
import { VOICE_PROVIDER_LABELS, normalizeVoiceProvider } from '@/lib/voice/voice-provider';
import type { VoiceProvider } from '@/lib/voice/voice-selection';

interface Props {
    status: VoiceProviderStatus | null;
    isAdmin: boolean;
    onChanged: (status: VoiceProviderStatus) => void;
}

/** Admin chọn nền tảng clone giọng cho mọi người dùng; người khác chỉ thấy nền tảng đang dùng. */
export function VoiceProviderSwitch({ status, isAdmin, onChanged }: Props) {
    const [pending, setPending] = useState<VoiceProvider | null>(null);
    const [saving, setSaving] = useState(false);
    if (!status) return null;
    const active = normalizeVoiceProvider(status.active_provider);

    if (!isAdmin) {
        return (
            <p className="text-xs text-gray-500">
                Nền tảng giọng: <strong className="text-gray-800">{VOICE_PROVIDER_LABELS[active]}</strong> · do Admin chọn
            </p>
        );
    }

    const confirm = async () => {
        if (!pending) return;
        setSaving(true);
        try {
            const next = await updateVoiceProvider(pending);
            toast.success(`Mọi người dùng giờ clone và tạo voice bằng ${VOICE_PROVIDER_LABELS[pending]}`);
            onChanged(next);
        } catch (e: any) {
            toast.error(e?.response?.data?.message || e?.message || 'Không đổi được nền tảng giọng');
        } finally {
            setSaving(false);
            setPending(null);
        }
    };

    const pendingLabel = pending ? VOICE_PROVIDER_LABELS[pending] : '';

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500 font-medium">Nền tảng giọng</span>
            <div className="flex p-1 bg-gray-100 rounded-xl" role="radiogroup" aria-label="Nền tảng giọng">
                {status.providers.map((p) => {
                    const id = normalizeVoiceProvider(p.id);
                    const on = id === active;
                    return (
                        <button
                            key={p.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            disabled={on || !p.configured || saving}
                            title={p.configured ? undefined : `Chưa cấu hình khoá ${p.label} ở BE`}
                            onClick={() => setPending(id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:cursor-not-allowed
                                ${on ? 'bg-white text-violet-700 shadow-sm' : p.configured ? 'text-gray-600 hover:text-gray-900' : 'text-gray-300'}`}
                        >
                            {p.label}{p.configured ? '' : ' (chưa có khoá)'}
                        </button>
                    );
                })}
            </div>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700">Admin</span>
            <ConfirmModal
                isOpen={pending !== null}
                onClose={() => { if (!saving) setPending(null); }}
                onConfirm={confirm}
                title={`Chuyển sang ${pendingLabel}?`}
                description={
                    <div className="space-y-2 text-xs text-gray-600">
                        <p>Mọi người dùng sẽ clone giọng và tạo voice bằng <strong>{pendingLabel}</strong>.</p>
                        <p>Giọng đã clone trên {VOICE_PROVIDER_LABELS[active]} sẽ tạm ẩn khỏi danh sách (không bị xoá), chuyển lại là thấy.</p>
                    </div>
                }
                confirmText="Chuyển nền tảng"
                cancelText="Huỷ"
                variant="primary"
                isLoading={saving}
            />
        </div>
    );
}
