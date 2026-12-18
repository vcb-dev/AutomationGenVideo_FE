'use client';

import { useState, useRef, useEffect } from 'react';
import {
    Mic,
    AudioLines,
    Volume2,
    Download,
    Upload,
    Trash2,
    ChevronDown,
    Wand2,
    RefreshCw,
    FolderOpen,
    Check,
    CreditCard,
    ExternalLink,
    AlertTriangle,
    X,
    Zap,
    History,
    FileText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/auth-store';
import { UserRole } from '@/types/auth';
import {
    isUsableVoice,
    removeVoiceFromList,
    pickDefaultVoice,
    findDuplicateClonedVoice,
    type Voice,
    type VoiceProvider,
} from '@/lib/voice/voice-selection';
import {
    createActionLock, createLatestGuard, VOICE_PROVIDER_LABELS, VOICE_PROVIDER_RECHARGE_URLS,
    isProviderMismatchError, normalizeVoiceProvider, providerSwitchedMessage, providerUsesClonePromptText,
} from '@/lib/voice/voice-provider';
import { deleteClonedVoice } from '@/lib/voice/delete-voice';
import { buildConfirmContent, confirmProviderLabel, type VoiceAction } from '@/lib/voice/voice-action-confirm';
import { TTS_LANGUAGES as LANGUAGES, TTS_LANGUAGE_TO_MINIMAX as LANGUAGE_TO_MINIMAX, cloneLanguageCodeFromVoiceName, inferTtsLanguageFromVoiceName } from '@/lib/voice/tts-languages';
import { fetchWithAuth } from '@/lib/api-client';
import { downloadSrtFile, checkDuplicateVoice, getVoiceProvider, type DuplicateCheckResult, type VoiceProviderStatus } from '@/lib/api/voice-tts';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { VoiceHistoryTab } from './components/VoiceHistoryTab';
import { VoiceProviderSwitch } from './components/VoiceProviderSwitch';
import { CartesiaImportButton } from './components/CartesiaImportButton';



// Đơn giá mặc định của MiniMax khi BE chưa cấu hình env MINIMAX_VND_PER_1K_CHARS:
// gói 250.000đ / 500.000 ký tự → 500đ mỗi 1.000 ký tự. BE trả giá khác 0 thì dùng giá BE.
const DEFAULT_VND_PER_1K_CHARS = 500;

// Giới hạn file mẫu để clone. Khớp cả ba tầng: FileInterceptor của BE
// (ai-integration.controller.ts) và upload_audio của MiniMax đều chặn ở 20MB —
// chặn sớm tại đây để người dùng không chờ upload xong mới nhận lỗi.
const MAX_CLONE_FILE_MB = 20;
const MAX_CLONE_FILE_SIZE = MAX_CLONE_FILE_MB * 1024 * 1024;

// Khớp cột name của bảng Voice. Chặn ngay ở ô nhập vì tên quá dài chỉ bị DB từ
// chối SAU khi MiniMax đã clone xong và đã tính phí — AI service cũng chặn lại
// một lần nữa (xem _validate_clone_input), đây chỉ là để người dùng biết sớm.
const MAX_VOICE_NAME_LEN = 255;

// Helper to get API URL
const getApiUrl = () => {
    return (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/$/, '');
};

// Helper to build auth header
const getAuthHeaders = (): Record<string, string> => {
    return {};
};

/* ────────────────────────── Sub-components ─────────────────── */
function SelectDropdown({
    icon: Icon,
    value,
    options,
    onChange,
    label,
}: {
    icon: React.ElementType;
    value: string;
    options: string[];
    onChange: (v: string) => void;
    label: string;
}) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [open]);

    return (
        <div className="relative" ref={containerRef}>
            <p className="text-xs text-gray-500 mb-1.5 font-medium">{label}</p>
            <button
                onClick={() => setOpen(!open)}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 hover:bg-gray-50 hover:border-gray-300 transition-all duration-150 shadow-sm"
            >
                <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <span className="flex-1 text-left truncate">{value}</span>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl shadow-black/10 z-20 max-h-52 overflow-y-auto">
                    {options.map((opt) => (
                        <button
                            key={opt}
                            onClick={() => { onChange(opt); setOpen(false); }}
                            className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors duration-100 first:rounded-t-xl last:rounded-b-xl
                                ${opt === value
                                    ? 'text-violet-700 bg-violet-50 font-medium'
                                    : 'text-gray-700 hover:bg-gray-50'}`}
                        >
                            {opt}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ── Hộp xác nhận cho thao tác tốn tiền / không hoàn tác (clone mới, xoá giọng) ── */
function ConfirmDialog({
    action,
    providerLabel,
    onCancel,
    onConfirm,
}: {
    action: VoiceAction;
    providerLabel: string;
    onCancel: () => void;
    onConfirm: () => void;
}) {
    const content = buildConfirmContent(action, providerLabel);
    const isDanger = content.tone === 'danger';

    // Esc để huỷ — thao tác huỷ phải luôn dễ hơn thao tác xác nhận
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onCancel();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onCancel]);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
            onClick={onCancel}
        >
            <div
                role="dialog"
                aria-modal="true"
                className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-200 p-5"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0
                        ${isDanger ? 'bg-red-100' : 'bg-cyan-100'}`}>
                        {isDanger
                            ? <Trash2 className="w-5 h-5 text-red-600" />
                            : <AudioLines className="w-5 h-5 text-cyan-600" />}
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-gray-800">{content.title}</h3>
                        <p className="text-xs text-gray-600 mt-1 leading-relaxed">{content.description}</p>
                    </div>
                    <button
                        onClick={onCancel}
                        className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors flex-shrink-0"
                        title="Đóng"
                    >
                        <X className="w-4 h-4 text-gray-400" />
                    </button>
                </div>

                <div className={`mt-4 flex gap-2 p-3 rounded-xl border text-[11px] leading-relaxed
                    ${isDanger
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{content.warning}</span>
                </div>

                <div className="mt-5 flex gap-2">
                    <button
                        onClick={onCancel}
                        className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                        Huỷ
                    </button>
                    <button
                        onClick={onConfirm}
                        className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white transition-all duration-200
                            ${isDanger
                                ? 'bg-red-600 hover:bg-red-700 shadow-md shadow-red-200'
                                : 'bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-600 hover:to-teal-600 shadow-md shadow-cyan-200'}`}
                    >
                        {content.confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ── Right panel: cloned voice directory + upload ── */
function VoiceContextPanel({
    voices,
    selectedVoiceId,
    onSelectVoiceId,
    cloneFile,
    fileInputRef,
    onFileChange,
    onFileClear,
    cloneVoiceName,
    onCloneVoiceNameChange,
    cloneGender,
    onCloneGenderChange,
    clonePromptText,
    onClonePromptTextChange,
    isCloning,
    onCloneSubmit,
    onRefreshVoices,
    onRequestDelete,
    deletingVoiceId,
    activeProvider,
    providerLabel,
}: {
    voices: Voice[];
    selectedVoiceId: string;
    onSelectVoiceId: (id: string) => void;
    cloneFile: File | null;
    fileInputRef: React.RefObject<HTMLInputElement>;
    onFileChange: (f: File | null) => void;
    onFileClear: () => void;
    cloneVoiceName: string;
    onCloneVoiceNameChange: (v: string) => void;
    cloneGender: 'male' | 'female';
    onCloneGenderChange: (g: 'male' | 'female') => void;
    clonePromptText: string;
    onClonePromptTextChange: (v: string) => void;
    isCloning: boolean;
    onCloneSubmit: () => void;
    onRefreshVoices: () => void;
    onRequestDelete: (voice: Voice) => void;
    deletingVoiceId: string | null;
    activeProvider: VoiceProvider;
    providerLabel: string;
}) {
    // Cùng luật với chỗ tự chọn giọng và nút Tạo giọng nói — xem isUsableVoice.
    const clonedVoices = voices.filter((v) => isUsableVoice(v, activeProvider));

    return (
        <div className="mt-4 pt-4 border-t border-gray-100 space-y-4">
                {/* Directory header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span className="font-medium">Thư mục giọng mẫu ({clonedVoices.length})</span>
                    </div>
                    <button
                        onClick={onRefreshVoices}
                        className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-gray-100 transition-colors"
                        title="Tải lại danh sách"
                    >
                        <RefreshCw className="w-3.5 h-3.5 text-gray-400 hover:text-gray-600 transition-colors" />
                    </button>
                </div>

                {/* Cloned voice list */}
                {clonedVoices.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {clonedVoices.map((voice) => {
                            const isSelected = selectedVoiceId === voice.voice_id;
                            const isDeleting = deletingVoiceId === voice.voice_id;
                            return (
                                // Hàng là div chứ không phải button: nút xoá nằm bên trong,
                                // mà button lồng trong button là HTML không hợp lệ (React cảnh báo,
                                // và click nút xoá sẽ kích hoạt luôn cả chọn giọng).
                                <div
                                    key={voice.voice_id}
                                    className={`w-full flex items-center gap-1 pl-3 pr-1.5 py-2 rounded-xl border transition-all duration-150
                                        ${isSelected
                                            ? 'bg-cyan-50 border-cyan-300 text-cyan-800 font-medium'
                                            : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-700'}
                                        ${isDeleting ? 'opacity-50' : ''}`}
                                >
                                    <button
                                        onClick={() => onSelectVoiceId(voice.voice_id)}
                                        disabled={isDeleting}
                                        className="flex-1 flex items-center justify-between gap-2 min-w-0 text-left disabled:cursor-not-allowed"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Mic className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-cyan-600' : 'text-gray-400'}`} />
                                            <div className="truncate">
                                                <p className="text-xs font-semibold leading-tight truncate">{voice.name}</p>
                                                <p className="text-[10px] text-gray-400 mt-0.5 capitalize leading-none">{voice.gender ?? '—'} · {voice.provider ?? '—'}</p>
                                            </div>
                                        </div>
                                        {isSelected && <Check className="w-3.5 h-3.5 text-cyan-600 flex-shrink-0" />}
                                    </button>
                                    <button
                                        onClick={() => onRequestDelete(voice)}
                                        disabled={isDeleting}
                                        title={`Xoá giọng "${voice.name}"`}
                                        aria-label={`Xoá giọng ${voice.name}`}
                                        // gray-400 chứ không nhạt hơn: gray-300 chìm hẳn vào nền
                                        // cyan của hàng đang chọn, gần như không thấy nút đâu
                                        className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors flex-shrink-0 disabled:cursor-not-allowed"
                                    >
                                        {isDeleting ? (
                                            <svg className="w-3.5 h-3.5 animate-spin text-red-500" viewBox="0 0 24 24" fill="none">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                            </svg>
                                        ) : (
                                            <Trash2 className="w-3.5 h-3.5" />
                                        )}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="text-center py-2 bg-gray-50 border border-dashed border-gray-200 rounded-xl">
                        <p className="text-xs text-gray-400">Chưa có giọng clone nào.</p>
                    </div>
                )}

                {/* Divider */}
                <div className="flex items-center gap-2">
                    <div className="flex-1 h-px bg-gray-200" />
                    <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">hoặc tải giọng mới</span>
                    <div className="flex-1 h-px bg-gray-200" />
                </div>

                {/* New clone parameters */}
                <div className="space-y-2.5">
                    <div>
                        <p className="text-[10px] text-gray-500 mb-1 font-medium">Tên giọng nói mới</p>
                        <input
                            type="text"
                            value={cloneVoiceName}
                            onChange={(e) => onCloneVoiceNameChange(e.target.value)}
                            maxLength={MAX_VOICE_NAME_LEN}
                            placeholder="Nhập tên KOC / tên bạn..."
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-700 placeholder-gray-400 shadow-sm
                                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 transition-all duration-200"
                        />
                    </div>

                    <div>
                        <p className="text-[10px] text-gray-500 mb-1 font-medium">Giới tính giọng</p>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => onCloneGenderChange('female')}
                                className={`py-1.5 rounded-lg border text-xs font-medium transition-all
                                    ${cloneGender === 'female'
                                        ? 'bg-pink-50 border-pink-300 text-pink-700'
                                        : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                            >
                                Nữ (Female)
                            </button>
                            <button
                                onClick={() => onCloneGenderChange('male')}
                                className={`py-1.5 rounded-lg border text-xs font-medium transition-all
                                    ${cloneGender === 'male'
                                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                                        : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                            >
                                Nam (Male)
                            </button>
                        </div>
                    </div>

                    {/* Upload zone */}
                    <div
                        onClick={() => !isCloning && fileInputRef.current?.click()}
                        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (isCloning) return;
                            const dropped = e.dataTransfer.files?.[0];
                            if (dropped) onFileChange(dropped);
                        }}
                        className={`flex flex-col items-center justify-center gap-2.5 py-6 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-200
                            ${cloneFile
                                ? 'border-cyan-300 bg-cyan-50'
                                : 'border-gray-200 hover:border-cyan-300 hover:bg-cyan-50/50'}
                            ${isCloning ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            disabled={isCloning}
                            onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
                        />
                        {cloneFile ? (
                            <>
                                <div className="w-8 h-8 rounded-lg bg-cyan-100 flex items-center justify-center">
                                    <AudioLines className="w-4 h-4 text-cyan-600" />
                                </div>
                                <div className="text-center px-2">
                                    <p className="text-[11px] font-semibold text-gray-800 truncate max-w-[200px]">{cloneFile.name}</p>
                                    <p className="text-[10px] text-gray-500 mt-0.5">{(cloneFile.size / 1024 / 1024).toFixed(2)} MB</p>
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); onFileClear(); }}
                                    disabled={isCloning}
                                    className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 transition-colors"
                                >
                                    <Trash2 className="w-3 h-3" /> Xóa file
                                </button>
                            </>
                        ) : (
                            <>
                                <div className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center">
                                    <Upload className="w-4 h-4 text-gray-400" />
                                </div>
                                <div className="text-center px-2">
                                    <p className="text-xs font-medium text-gray-600">Chọn hoặc thả file audio</p>
                                    <p className="text-[10px] text-gray-400 mt-0.5">Hỗ trợ MP3, WAV (tối đa {MAX_CLONE_FILE_MB}MB)</p>
                                </div>
                            </>
                        )}
                    </div>

                    {providerUsesClonePromptText(activeProvider) && (
                    <div>
                        <div className="flex items-center justify-between mb-1">
                            <p className="text-[10px] text-gray-500 font-medium">Nội dung câu nói trong file mẫu (Tùy chọn)</p>
                            <span className="text-[9px] text-teal-600 bg-teal-50 px-1.5 py-0.5 rounded font-semibold">Tự nhận diện nếu để trống</span>
                        </div>
                        <textarea
                            value={clonePromptText}
                            onChange={(e) => onClonePromptTextChange(e.target.value)}
                            placeholder="Để trống để AI tự động nhận diện từ audio, hoặc dán câu nói trong file mẫu để chuẩn xác tuyệt đối..."
                            rows={2}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-700 placeholder-gray-400 shadow-sm focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 transition-all duration-200 resize-none"
                        />
                    </div>
                    )}

                    {cloneFile && (
                        <button
                            onClick={onCloneSubmit}
                            disabled={isCloning || !cloneVoiceName.trim()}
                            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200
                                ${isCloning || !cloneVoiceName.trim()
                                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                    : 'bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-600 hover:to-teal-600 text-white shadow-md shadow-cyan-200 hover:-translate-y-0.5'}`}
                        >
                            {isCloning ? (
                                <>
                                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                    </svg>
                                    Đang Clone Giọng AI...
                                </>
                            ) : (
                                <>
                                    <AudioLines className="w-4 h-4" />
                                    Clone Giọng {providerLabel}
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>
        );
}

/* ─────────────────────────── Page ──────────────────────────── */
export default function CloneVoicePage() {
    const [voices, setVoices] = useState<Voice[]>([]);
    // Rỗng cho tới khi tải xong danh sách. Bản cũ khởi tạo bằng voice_id của giọng
    // HuyK gõ cứng — giọng HeyGen, endpoint TTS ở đây không dùng được, nên nó chỉ
    // làm trang trông như đang chọn sẵn một giọng mà bấm Tạo là báo lỗi.
    const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
    const [text, setText] = useState('');
    const [ttsLang, setTtsLang] = useState('Tiếng Việt');
    const selectedVoiceName = voices.find((v) => v.voice_id === selectedVoiceId)?.name;
    // Chọn giọng nước nào thì ngôn ngữ đọc tự nhảy sang nước đó (không rõ nước thì về Tiếng Việt), vẫn đổi tay được
    useEffect(() => {
        setTtsLang(inferTtsLanguageFromVoiceName(selectedVoiceName) ?? LANGUAGES[0]);
    }, [selectedVoiceId, selectedVoiceName]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
    // Link riêng cho nút tải về (proxy BE + ?download=1 → server trả Content-Disposition
    // attachment). Thuộc tính download của <a> bị trình duyệt bỏ qua với link cross-origin
    // nên không dựa vào nó được.
    const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
    // Tên file tải về, dạng "<tên giọng>_<ngày>_<giờ phút>.mp3" — BE nhận qua ?filename=
    const [downloadName, setDownloadName] = useState<string | null>(null);
    // File phụ đề .SRT đồng bộ với file audio
    const [generatedSrtContent, setGeneratedSrtContent] = useState<string | null>(null);
    const [srtDownloadName, setSrtDownloadName] = useState<string | null>(null);
    // Đơn giá VND / 1000 ký tự (BE trả kèm trong /ai/voice/list; 0 = chưa cấu hình → ẩn phần tiền)
    const [vndPer1kChars, setVndPer1kChars] = useState(0);
    // Nền tảng clone giọng Admin chọn cho mọi người (BE trả kèm /ai/voice/list)
    const [activeProvider, setActiveProvider] = useState<VoiceProvider>('minimax');
    const [providerStatus, setProviderStatus] = useState<VoiceProviderStatus | null>(null);
    const providerLabel = VOICE_PROVIDER_LABELS[activeProvider];

    // Cloning states
    const [cloneFile, setCloneFile] = useState<File | null>(null);
    const [cloneVoiceName, setCloneVoiceName] = useState('');
    const [cloneGender, setCloneGender] = useState<'male' | 'female'>('female');
    const [clonePromptText, setClonePromptText] = useState('');
    const [isCloning, setIsCloning] = useState(false);
    // Thao tác đang chờ xác nhận (clone mới hoặc xoá giọng) — null = không mở hộp thoại
    const [pendingAction, setPendingAction] = useState<VoiceAction | null>(null);
    const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const cloneLockRef = useRef(createActionLock());
    const voicesFetchGuardRef = useRef(createLatestGuard());

    const user = useAuthStore((s) => s.user);
    const isAdmin = Boolean(user?.roles?.includes(UserRole.ADMIN));
    const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');
    const [showDuplicateModal, setShowDuplicateModal] = useState(false);
    const [duplicateVoiceItem, setDuplicateVoiceItem] = useState<DuplicateCheckResult['existing_item'] | null>(null);

    // Hạn mức tạo voice theo ngày (mặc định 8 lượt/ngày, Admin cấp thêm)
    const [quota, setQuota] = useState<{
        date: string;
        default_limit: number;
        used_count: number;
        granted_extra: number;
        total_allowed: number;
        remaining: number;
    }>({
        date: '',
        default_limit: 8,
        used_count: 0,
        granted_extra: 0,
        total_allowed: 8,
        remaining: 8,
    });

    const maxChars = 5000;
    // Nền tảng tính phí theo ký tự — ước tính tiền cho đoạn text hiện tại.
    // MiniMax: BE chưa cấu hình giá thì dùng giá mặc định để ô tiền luôn hiển thị.
    // Cartesia: chưa có giá mặc định → BE chưa cấu hình thì ẩn ô tiền.
    const effectiveVndPer1k = vndPer1kChars > 0 ? vndPer1kChars : (activeProvider === 'minimax' ? DEFAULT_VND_PER_1K_CHARS : 0);
    const estimatedCostVnd = Math.round((text.length / 1000) * effectiveVndPer1k);

    // Fetch daily quota
    const fetchQuota = async () => {
        try {
            const res = await fetchWithAuth(`${getApiUrl()}/ai/voice/quota`);
            if (!res.ok) return;
            const data = await res.json();
            if (data && typeof data === 'object') {
                setQuota(data);
            }
        } catch (error) {
            console.error('Fetch quota error:', error);
        }
    };

    // Fetch voices on mount
    const fetchVoices = async () => {
        const ticket = voicesFetchGuardRef.current.next();
        try {
            const res = await fetchWithAuth(`${getApiUrl()}/ai/voice/list`);
            if (!res.ok) throw new Error('Không thể lấy danh sách giọng nói');
            const data = await res.json();
            if (!voicesFetchGuardRef.current.isLatest(ticket)) return;
            if (data.success && data.voices) {
                const provider = normalizeVoiceProvider(data.active_provider);
                setActiveProvider(provider);
                setVoices(data.voices);
                setVndPer1kChars(Number(data.pricing?.vnd_per_1k_chars) || 0);
                if (data.quota) {
                    setQuota(data.quota);
                }
                // Cùng luật với thư mục bên phải và với nút Tạo giọng nói — xem
                // pickDefaultVoice. Tự chọn một giọng KHÔNG hiện trong thư mục là
                // cách cũ để người dùng đọc bằng giọng họ không hề thấy mình chọn.
                setSelectedVoiceId((current) => pickDefaultVoice(data.voices, current, provider));
            }
        } catch (error: any) {
            if (!voicesFetchGuardRef.current.isLatest(ticket)) return;
            console.error('Fetch voices error:', error);
            toast.error(error.message || 'Lỗi khi tải danh sách giọng nói');
        }
    };

    // Admin đổi nền tảng ở phiên khác → tải lại cả danh sách giọng lẫn ô chọn nền tảng
    const refreshProviderState = () => {
        fetchVoices();
        getVoiceProvider().then(setProviderStatus).catch(() => {});
    };

    useEffect(() => {
        fetchVoices();
        fetchQuota();
        getVoiceProvider().then(setProviderStatus).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleFileSelect = (f: File | null) => {
        if (!f) {
            setCloneFile(null);
            return;
        }
        if (!f.type.startsWith('audio/')) {
            toast.error('Vui lòng chọn file audio (MP3, WAV...)');
            return;
        }
        if (f.size > MAX_CLONE_FILE_SIZE) {
            toast.error(`File audio vượt quá ${MAX_CLONE_FILE_MB}MB`);
            return;
        }
        setCloneFile(f);
    };

    const clearCloneFile = () => {
        setCloneFile(null);
        // Reset the native input value too, otherwise re-selecting the same file
        // afterwards doesn't fire a change event.
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    // Bước 1 của clone: kiểm tra đầu vào rồi MỞ HỘP XÁC NHẬN. Clone bị MiniMax tính
    // phí ngay từ lần bấm đầu tiên nên không cho bấm nhầm là chạy luôn.
    const requestClone = () => {
        if (quota && quota.remaining <= 0) {
            toast.error('Bạn đã sử dụng hết hạn mức tạo voice hôm nay (8 lượt). Vui lòng liên hệ Admin để được cấp thêm lượt.');
            return;
        }

        if (!cloneFile || !cloneVoiceName.trim()) {
            toast.error('Vui lòng điền tên giọng và chọn file audio mẫu');
            return;
        }

        // Chặn sớm clone trùng tên trong nền tảng đang dùng (server cũng chặn) — mỗi lần clone
        // đều tính phí và tạo voice_id mới, trùng tên gần như luôn là thao tác nhầm.
        const dupe = findDuplicateClonedVoice(voices, cloneVoiceName, activeProvider);
        if (dupe) {
            toast.error(`Đã có giọng clone tên "${dupe.name}". Đặt tên khác hoặc xoá giọng cũ trước khi clone lại (mỗi lần clone đều tính phí).`);
            return;
        }

        setPendingAction({
            kind: 'add',
            voiceName: cloneVoiceName.trim(),
            fileName: cloneFile.name,
            sizeBytes: cloneFile.size,
            gender: cloneGender,
        });
    };

    // Mở hộp xác nhận xoá — việc xoá thật nằm ở performDelete()
    const requestDelete = (voice: Voice) => {
        setPendingAction({ kind: 'delete', voiceName: voice.name, voiceId: voice.voice_id, provider: voice.provider });
    };

    // Xoá giọng: BE gọi MiniMax xoá trước rồi mới xoá bản ghi, nên xoá xong là mất hẳn.
    const performDelete = async (voiceId: string, voiceName: string, voiceProviderLabel = providerLabel) => {
        setDeletingVoiceId(voiceId);
        const deletingToast = toast.loading(`Đang xoá giọng "${voiceName}"...`);

        try {
            const result = await deleteClonedVoice(voiceId, {
                apiUrl: getApiUrl(),
                authHeaders: getAuthHeaders(),
                fetchImpl: fetchWithAuth,
            });

            const remaining = removeVoiceFromList(voices, voiceId);
            setVoices(remaining);
            setSelectedVoiceId((current) => pickDefaultVoice(remaining, current, activeProvider));

            toast.success(
                result.provider_deleted === false
                    ? `Đã xoá giọng "${voiceName}" khỏi danh sách (giọng này vốn không còn trên ${voiceProviderLabel}).`
                    : `Đã xoá giọng "${voiceName}".`,
                { id: deletingToast },
            );
        } catch (error: any) {
            console.error('Delete voice error:', error);
            toast.error(error.message || 'Lỗi khi xoá giọng', { id: deletingToast });
        } finally {
            setDeletingVoiceId(null);
        }
    };

    // Bước 2 của clone. Chạy nền + poll trạng thái thay vì 1 request chờ trực
    // tiếp — mạng tới Minimax có thể chập chờn vài phút, request đồng bộ dễ bị
    // BE/trình duyệt tự timeout dù cuối cùng Minimax vẫn xử lý xong.
    const performClone = async () => {
        if (!cloneFile || !cloneVoiceName.trim()) return;
        // Khoá ngay trước await để bấm đúp trong lúc chờ getVoiceProvider không gửi 2 job clone song song
        if (!cloneLockRef.current.tryAcquire()) return;
        setIsCloning(true);

        try {
            // Clone tính phí ngay — Admin vừa đổi nền tảng ở phiên khác thì dừng, không clone nhầm nền tảng
            const latest = await getVoiceProvider().catch(() => null);
            const switched = providerSwitchedMessage(latest?.active_provider, activeProvider);
            if (switched) {
                if (latest) setProviderStatus(latest);
                fetchVoices();
                toast.error(switched);
                return;
            }

            const loadingToast = toast.loading('Đang tải audio lên...');

            try {
                const formData = new FormData();
                formData.append('file', cloneFile);
                // Trim để khớp với chỗ chặn trùng tên (cả FE lẫn AI đều so tên đã trim) —
                // gửi nguyên khoảng trắng thừa thì tên lưu vào DB lệch với tên vừa kiểm tra.
                formData.append('voice_name', cloneVoiceName.trim());
                formData.append('gender', cloneGender);
                // Cartesia bắt buộc ngôn ngữ của mẫu giọng — đoán từ tên ("HuyK TH" → th); MiniMax bỏ qua
                formData.append('language', cloneLanguageCodeFromVoiceName(cloneVoiceName));
                if (providerUsesClonePromptText(activeProvider) && clonePromptText.trim()) {
                    formData.append('prompt_text', clonePromptText.trim());
                }

                const startRes = await fetchWithAuth(`${getApiUrl()}/ai/voice/clone/start`, {
                    method: 'POST',
                    body: formData,
                });

                if (!startRes.ok) {
                    // BE Nest trả { message }, AI service (Django) trả { error } — đọc cả hai
                    const errMessage = await startRes.json().then((d) => d.error || d.message).catch(() => null);
                    throw new Error(errMessage || 'Lỗi khi bắt đầu clone giọng nói');
                }

                const startData = await startRes.json();
                const jobId = startData.job_id;
                if (!jobId) {
                    throw new Error('Không nhận được job_id từ server');
                }

                // Poll trạng thái — mạng xấu có thể khiến job mất vài phút mới xong.
                const POLL_INTERVAL_MS = 4000;
                const MAX_POLL_MS = 10 * 60 * 1000; // 10 phút
                const startedAt = Date.now();

                // eslint-disable-next-line no-constant-condition
                while (true) {
                    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));

                    const statusRes = await fetchWithAuth(`${getApiUrl()}/ai/voice/clone/status/${encodeURIComponent(String(jobId))}`);
                    if (!statusRes.ok) {
                        throw new Error('Không thể kiểm tra trạng thái clone');
                    }
                    const statusData = await statusRes.json();

                    if (statusData.status === 'completed') {
                        toast.success(`Đã clone giọng "${statusData.voice?.name}" thành công!`, { id: loadingToast });
                        clearCloneFile();
                        setCloneVoiceName('');
                        setClonePromptText('');
                        if (statusData.voice?.voice_id) setSelectedVoiceId(statusData.voice.voice_id);
                        await fetchVoices();
                        await fetchQuota();
                        break;
                    }
                    if (statusData.status === 'error') {
                        throw new Error(statusData.message || 'Clone thất bại');
                    }
                    if (Date.now() - startedAt > MAX_POLL_MS) {
                        throw new Error(`Clone đang mất nhiều thời gian hơn dự kiến — mạng tới ${providerLabel} có thể đang chập chờn. Vui lòng thử lại sau.`);
                    }
                    toast.loading(statusData.message || 'Đang xử lý...', { id: loadingToast });
                }
            } catch (error: any) {
                console.error('Clone error:', error);
                toast.error(error.message || 'Lỗi khi clone giọng nói', { id: loadingToast });
            }
        } finally {
            cloneLockRef.current.release();
            setIsCloning(false);
        }
    };

    // Handle TTS generation
    const handleGenerate = async (skipDuplicateCheck = false) => {
        if (!text.trim()) {
            toast.error('Vui lòng nhập văn bản cần đọc');
            return;
        }

        if (quota && quota.remaining <= 0) {
            toast.error('Bạn đã sử dụng hết hạn mức tạo voice hôm nay (8 lượt). Vui lòng liên hệ Admin để được cấp thêm lượt.');
            return;
        }

        const usable = isUsableVoice(voices.find((v) => v.voice_id === selectedVoiceId), activeProvider);
        if (!usable) {
            toast.error(`Vui lòng chọn một giọng đã clone (${providerLabel}) trong danh sách, hoặc clone giọng mới trước.`);
            return;
        }

        // Kiểm tra kịch bản trùng lặp để tránh người dùng tạo nhiều lần gây tốn tiền
        if (!skipDuplicateCheck) {
            try {
                const dupCheck = await checkDuplicateVoice(text, selectedVoiceId);
                if (dupCheck.is_duplicate && dupCheck.existing_item) {
                    setDuplicateVoiceItem(dupCheck.existing_item);
                    setShowDuplicateModal(true);
                    return;
                }
            } catch (dupErr) {
                console.warn('Check duplicate script failed, proceeding:', dupErr);
            }
        }

        setIsGenerating(true);
        const generatingToast = toast.loading('Đang chuyển văn bản thành giọng nói...');

        try {
            const res = await fetchWithAuth(`${getApiUrl()}/ai/voice/tts`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    text,
                    voice_id: selectedVoiceId,
                    speed: 1.0,
                    pitch: 0,
                    volume: 100,
                    language: LANGUAGE_TO_MINIMAX[ttsLang],
                    emotion: 'calm',
                }),
            });

            if (!res.ok) {
                const errBody = await res.json().catch(() => null);
                // Admin vừa đổi nền tảng giọng trong lúc trang đang mở → tải lại danh sách theo nền tảng mới
                if (isProviderMismatchError(errBody)) refreshProviderState();
                throw new Error(errBody?.error || errBody?.message || 'Không thể tạo giọng nói');
            }

            const data = await res.json();
            if (data.success && data.audio_url) {
                // Có audio_file_id (đã upload Drive) → phát + tải qua proxy stream của BE.
                // Link Drive uc?export=download không stream chuẩn cho <audio> (player
                // hiện 00:00) và tải về hay lỗi; link gốc chỉ giữ làm fallback.
                // Drive chưa cấu hình → BE trả audio_file_name, phát/tải qua proxy
                // stream thẳng từ AI (link /media/... gốc chết trên production).
                const proxyUrl = data.audio_file_id
                    ? `${getApiUrl()}/ai/voice/tts/audio/${data.audio_file_id}`
                    : data.audio_file_name
                        ? `${getApiUrl()}/ai/voice/tts/stream/${data.audio_file_name}`
                        : null;

                // Tên file tải về: "<tên giọng>_<ngày>_<giờ phút>.mp3", bỏ ký tự cấm trong tên file
                const voiceName = (voices.find((v) => v.voice_id === selectedVoiceId)?.name || 'voice')
                    .replace(/[\/\\:*?"<>|]+/g, ' ')
                    .trim();
                const now = new Date();
                const pad = (n: number) => String(n).padStart(2, '0');
                const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
                const fileName = `${voiceName}_${stamp}.mp3`;
                const srtFileName = `${voiceName}_${stamp}.srt`;

                setGeneratedUrl(proxyUrl ?? data.audio_url);
                setDownloadUrl(
                    proxyUrl
                        ? `${proxyUrl}?download=1&filename=${encodeURIComponent(fileName)}`
                        : data.audio_url,
                );
                setDownloadName(fileName);
                if (data.srt_content) {
                    setGeneratedSrtContent(data.srt_content);
                    setSrtDownloadName(srtFileName);
                } else {
                    setGeneratedSrtContent(null);
                    setSrtDownloadName(null);
                }
                toast.success('Đã tạo giọng nói thành công!', { id: generatingToast });
                await fetchQuota();
            } else {
                throw new Error(data.error || 'Tạo giọng nói thất bại');
            }
        } catch (error: any) {
            console.error('TTS error:', error);
            toast.error(error.message || 'Lỗi khi tạo giọng nói', { id: generatingToast });
        } finally {
            setIsGenerating(false);
        }
    };


    return (
        <div className="min-h-screen bg-gray-50 -m-6">
            {/* Main content */}
            <div className="max-w-7xl mx-auto px-6 py-8">

                {/* ── Tab Switcher cho mọi người dùng ── */}
                <div className="flex items-center gap-2 mb-6 p-1.5 bg-gray-200/60 border border-gray-200 rounded-2xl w-fit shadow-xs">
                    <button
                        onClick={() => setActiveTab('create')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                            activeTab === 'create'
                                ? 'bg-white text-gray-900 shadow-sm'
                                : 'text-gray-500 hover:text-gray-900'
                        }`}
                    >
                        <Mic className="w-4 h-4 text-violet-600" />
                        Tạo & Quản lý Voice
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                            activeTab === 'history'
                                ? 'bg-white text-gray-900 shadow-sm'
                                : 'text-gray-500 hover:text-gray-900'
                        }`}
                    >
                        <History className="w-4 h-4 text-violet-600" />
                        {isAdmin ? 'Lịch sử thao tác' : 'Lịch sử tạo Voice'}
                        {isAdmin && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700">
                                Admin
                            </span>
                        )}
                    </button>
                </div>

                {activeTab === 'history' ? (
                    <VoiceHistoryTab isAdmin={isAdmin} />
                ) : (
                    <>
                        {/* ── Top Quota Tracker Banner ── */}
                        <div className="mb-6 p-5 rounded-2xl bg-white border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm ${
                            quota.remaining > 0
                                ? 'bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-violet-200'
                                : 'bg-gradient-to-br from-amber-500 to-red-500 text-white shadow-amber-200'
                        }`}>
                            <Zap className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2.5">
                                <h3 className="text-base font-bold text-gray-900">
                                    Hạn mức tạo Voice hôm nay
                                </h3>
                                <span className={`px-3 py-0.5 rounded-full text-xs font-bold ${
                                    quota.remaining > 0
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                        : 'bg-red-100 text-red-800 border border-red-200'
                                }`}>
                                    {quota.remaining > 0 ? `Còn ${quota.remaining} lượt` : 'Hết lượt hôm nay'}
                                </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                                Mỗi ngày được cấp mặc định <strong>{quota.default_limit} lượt tạo voice</strong>.
                                {quota.granted_extra > 0 && (
                                    <span className="text-violet-700 font-semibold ml-1">
                                        (Admin đã cấp thêm +{quota.granted_extra} lượt)
                                    </span>
                                )}
                                {quota.remaining <= 0 && ' Khi dùng hết 8 lượt, cần Admin cấp thêm để tạo tiếp.'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-4 min-w-[260px]">
                        <div className="flex-1 bg-gray-50 p-3 rounded-xl border border-gray-100">
                            <div className="flex justify-between text-xs font-medium mb-1.5 text-gray-600">
                                <span>Đã dùng: <strong className="text-gray-900">{quota.used_count} / {quota.total_allowed} lượt</strong></span>
                                <span className="font-bold text-violet-700">
                                    {Math.round((quota.used_count / Math.max(1, quota.total_allowed)) * 100)}%
                                </span>
                            </div>
                            <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        quota.remaining > 0 ? 'bg-gradient-to-r from-violet-500 to-indigo-600' : 'bg-red-500'
                                    }`}
                                    style={{
                                        width: `${Math.min(100, (quota.used_count / Math.max(1, quota.total_allowed)) * 100)}%`,
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Nền tảng clone giọng: Admin đổi được, người khác chỉ xem */}
                <div className="mb-4 flex justify-end">
                    <VoiceProviderSwitch
                        status={providerStatus}
                        isAdmin={isAdmin}
                        onChanged={(st) => { setProviderStatus(st); fetchVoices(); }}
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">

                    {/* ── Left panel ── */}
                    <div>
                        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                            {/* Card header */}
                            <div className="flex items-center gap-3 mb-5">
                                <div className="w-10 h-10 rounded-xl bg-violet-100 flex items-center justify-center flex-shrink-0">
                                    <Mic className="w-5 h-5 text-violet-600" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="font-semibold text-gray-800">Text to Speech ({providerLabel} AI)</h2>
                                    <p className="text-xs text-gray-500">Nhập văn bản, chọn ngôn ngữ và tạo giọng nói tự nhiên</p>
                                </div>
                                {/* Hết token / hết hạn gói của nền tảng đang dùng → nạp tiền hoặc gia hạn ngay tại đây */}
                                <a
                                    href={VOICE_PROVIDER_RECHARGE_URLS[activeProvider]}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Mở trang nạp tiền / gia hạn gói ${providerLabel} (cần đăng nhập tài khoản ${providerLabel} của công ty)`}
                                    className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap flex-shrink-0"
                                >
                                    <CreditCard className="w-3.5 h-3.5" />
                                    Nạp tiền / Gia hạn {providerLabel}
                                    <ExternalLink className="w-3 h-3 opacity-60" />
                                </a>
                            </div>

                            {/* Textarea */}
                            <p className="text-xs text-gray-500 mb-2 font-medium">Kịch bản / Văn bản</p>
                            <div className="relative">
                                <textarea
                                    id="tts-text-input"
                                    value={text}
                                    onChange={(e) => setText(e.target.value.slice(0, maxChars))}
                                    placeholder="Nhập văn bản cần đọc..."
                                    rows={9}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3.5 text-sm text-gray-700 placeholder-gray-400 resize-none shadow-sm
                                        focus:outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 transition-all duration-200"
                                />
                                <div className="absolute bottom-3 right-3 flex items-center gap-2 text-xs">
                                    {effectiveVndPer1k > 0 && (
                                        <span
                                            className="px-2 py-0.5 rounded-md bg-green-50 border border-green-200 text-green-700 font-semibold cursor-help"
                                            title={`Đơn giá ${effectiveVndPer1k.toLocaleString('vi-VN')}đ / 1.000 ký tự${vndPer1kChars > 0 ? '' : ' (giá mặc định gói 250.000đ/500.000 ký tự — chỉnh qua env MINIMAX_VND_PER_1K_CHARS của BE)'}`}
                                        >
                                            💰 ≈ {estimatedCostVnd.toLocaleString('vi-VN')}đ
                                        </span>
                                    )}
                                    <span className="text-gray-400">{text.length} / {maxChars} ký tự</span>
                                </div>
                            </div>

                            {/* Language & Voice Controls */}
                            <div className="mt-4">
                                <SelectDropdown
                                    icon={Volume2}
                                    label="Ngôn ngữ đọc (TTS)"
                                    value={ttsLang}
                                    options={LANGUAGES}
                                    onChange={setTtsLang}
                                />
                            </div>


                            {/* Generate button */}
                            <button
                                id="generate-voice-btn"
                                onClick={() => handleGenerate()}
                                disabled={!text.trim() || isGenerating || (quota !== null && quota.remaining <= 0)}
                                className={`mt-5 w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl font-semibold text-sm transition-all duration-200
                                    ${text.trim() && !isGenerating && (quota === null || quota.remaining > 0)
                                        ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-lg shadow-violet-200 hover:-translate-y-0.5'
                                        : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
                            >
                                {isGenerating ? (
                                    <>
                                        <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                        </svg>
                                        Đang tạo giọng nói...
                                    </>
                                ) : quota !== null && quota.remaining <= 0 ? (
                                    <>
                                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                                        Hết lượt tạo voice hôm nay (Cần Admin cấp thêm)
                                    </>
                                ) : (
                                    <>
                                        <Wand2 className="w-4 h-4" />
                                        Tạo giọng nói
                                    </>
                                )}
                            </button>

                            {/* Audio result */}
                            {generatedUrl && (
                                <div className="mt-4 p-3.5 bg-violet-50 border border-violet-200 rounded-xl">
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center">
                                                <AudioLines className="w-4 h-4 text-violet-600" />
                                            </div>
                                            <div>
                                                <p className="text-xs font-semibold text-gray-800">Giọng nói đã tạo</p>
                                                <p className="text-[11px] text-gray-500">{downloadName ?? `${activeProvider}_voice.mp3`}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {generatedSrtContent && (
                                                <button
                                                    onClick={() => downloadSrtFile(generatedSrtContent, srtDownloadName ?? 'subtitles.srt')}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 text-xs font-medium transition-colors shadow-xs cursor-pointer"
                                                    title="Tải phụ đề (.SRT) cho CapCut/Premiere"
                                                >
                                                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>Tải SRT</span>
                                                </button>
                                            )}
                                            <a
                                                href={downloadUrl ?? generatedUrl}
                                                download={downloadName ?? `${activeProvider}_voice.mp3`}
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-100 hover:bg-violet-200 text-violet-700 text-xs font-medium transition-colors"
                                                title="Tải âm thanh MP3"
                                            >
                                                <Download className="w-3.5 h-3.5 text-violet-600" />
                                                <span>Tải MP3</span>
                                            </a>
                                        </div>
                                    </div>
                                    {/* Player nghe trực tiếp trên web — không cần tải về */}
                                    <audio
                                        ref={audioRef}
                                        src={generatedUrl}
                                        controls
                                        autoPlay
                                        className="w-full mt-3 h-10"
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ── Right panel ── */}
                    <div>
                        <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
                            {/* Section header */}
                            <div className="flex items-center gap-2 mb-4">
                                <Mic className="w-4 h-4 text-gray-400" />
                                <span className="text-sm font-semibold text-gray-700">Giọng đã clone</span>
                            </div>

                            {/* Giọng tạo thẳng trên trang Cartesia không tự có trong app — Admin nhập vào */}
                            {isAdmin && activeProvider === 'cartesia' && (
                                <div className="mb-3">
                                    <CartesiaImportButton onImported={fetchVoices} />
                                </div>
                            )}

                            {/* Cloned voice panel */}
                            <VoiceContextPanel
                                voices={voices}
                                selectedVoiceId={selectedVoiceId}
                                onSelectVoiceId={setSelectedVoiceId}
                                cloneFile={cloneFile}
                                fileInputRef={fileInputRef}
                                onFileChange={handleFileSelect}
                                onFileClear={clearCloneFile}
                                cloneVoiceName={cloneVoiceName}
                                onCloneVoiceNameChange={setCloneVoiceName}
                                cloneGender={cloneGender}
                                onCloneGenderChange={setCloneGender}
                                clonePromptText={clonePromptText}
                                onClonePromptTextChange={setClonePromptText}
                                isCloning={isCloning}
                                onCloneSubmit={requestClone}
                                onRefreshVoices={fetchVoices}
                                onRequestDelete={requestDelete}
                                deletingVoiceId={deletingVoiceId}
                                activeProvider={activeProvider}
                                providerLabel={providerLabel}
                            />
                        </div>
                    </div>

                </div>
                    </>
                )}
            </div>

            {pendingAction && (
                <ConfirmDialog
                    action={pendingAction}
                    providerLabel={confirmProviderLabel(pendingAction, activeProvider)}
                    onCancel={() => setPendingAction(null)}
                    onConfirm={() => {
                        const action = pendingAction;
                        setPendingAction(null);
                        if (action.kind === 'delete') {
                            performDelete(action.voiceId, action.voiceName, confirmProviderLabel(action, activeProvider));
                        } else {
                            performClone();
                        }
                    }}
                />
            )}

            {/* Modal cảnh báo kịch bản trùng lặp */}
            <ConfirmModal
                isOpen={showDuplicateModal}
                onClose={() => setShowDuplicateModal(false)}
                onConfirm={() => {
                    setShowDuplicateModal(false);
                    handleGenerate(true);
                }}
                title="Kịch bản này đã từng được tạo voice!"
                description={
                    <div className="space-y-3 text-xs text-gray-600">
                        <p>
                            Bạn đã từng tạo voice với nội dung kịch bản này vào lúc{' '}
                            <strong className="text-gray-900 font-semibold">
                                {duplicateVoiceItem?.created_at ? new Date(duplicateVoiceItem.created_at).toLocaleString('vi-VN') : ''}
                            </strong>
                            {duplicateVoiceItem?.voice_name && (
                                <> (Giọng: <strong className="text-violet-700">{duplicateVoiceItem.voice_name}</strong>)</>
                            )}.
                        </p>
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 space-y-2">
                            <div>
                                💡 <strong>Tiết kiệm chi phí:</strong> Bạn có thể mở tab <strong>&ldquo;Lịch sử tạo Voice&rdquo;</strong> để nghe và tải lại file âm thanh (.MP3) cũng như phụ đề (.SRT) đã lưu mà không tốn thêm chi phí!
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowDuplicateModal(false);
                                    setActiveTab('history');
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs"
                            >
                                <History className="w-3.5 h-3.5" />
                                Mở Lịch sử tạo Voice ngay
                            </button>
                        </div>
                    </div>
                }
                confirmText="Vẫn muốn tạo mới"
                cancelText="Đóng"
                variant="primary"
            />
        </div>
    );
}
