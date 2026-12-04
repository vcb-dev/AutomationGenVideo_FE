'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowRight, Loader2, Plus, Users, Vote, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { createClass, listClasses, voteApiError } from '@/lib/vote-class/api';
import type { VoteClassList, VoteClassListItem } from '@/types/vote-class';
import { canHostVote, formatDateTime, StatusBadge } from '@/components/vote-class/shared';
import { ActionButton } from '@/components/lucky-spin/ActionButton';
import { SegToggle } from '@/components/lucky-spin/SegToggle';
import { cardClass, fieldLabelClass, inputClass, mutedClass, pageTitleClass } from '@/components/lucky-spin/styles';

type Tab = 'hosted' | 'attended' | 'all';
const DEFAULT_PRIZES = ['Giải Nhất', 'Giải Nhì', 'Giải Ba', 'Giải Khuyến khích'];
const MAX_PRIZES = 10;

export default function VoteClassListPage() {
  const user = useAuthStore((s) => s.user);
  const roles = (user?.roles ?? []) as string[];
  const canHost = canHostVote(roles);
  const canSeeAll = roles.includes('ADMIN') || roles.includes('MANAGER');

  const [data, setData] = useState<VoteClassList | null>(null);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<Tab>(canHost ? 'hosted' : 'attended');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await listClasses());
      setLoadError('');
    } catch (err) {
      setLoadError(voteApiError(err, 'Không tải được danh sách lớp'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // MANAGER chưa tổ chức lớp nào: mở thẳng "Tất cả lớp" thay vì tab trống "Tôi tổ chức".
  const autoTabRef = useRef(false);
  useEffect(() => {
    if (!data || autoTabRef.current) return;
    autoTabRef.current = true;
    if (canSeeAll && data.hosted.length === 0 && data.all.length > 0) setTab('all');
  }, [data, canSeeAll]);

  const tabs = useMemo(() => {
    const t: { value: Tab; label: string }[] = [];
    if (canHost) t.push({ value: 'hosted', label: 'Tôi tổ chức' });
    t.push({ value: 'attended', label: 'Tôi tham gia' });
    if (canSeeAll) t.push({ value: 'all', label: 'Tất cả lớp' });
    return t;
  }, [canHost, canSeeAll]);

  const items = data ? data[tab] : [];
  const live = items.filter((c) => c.status !== 'ENDED');
  const past = items.filter((c) => c.status === 'ENDED');
  const hrefFor = (c: VoteClassListItem) =>
    tab === 'attended' ? `/dashboard/class-vote/${c.id}` : `/dashboard/tools/class-vote/host/${c.id}`;

  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-[#0B0E14]">
      <div className="mx-auto max-w-6xl px-2 py-6 sm:px-6">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
          <div>
            <h1 className={cn(pageTitleClass, 'flex items-center gap-3 text-[30px] sm:text-[36px]')}>
              <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#FFF8E7] dark:bg-[#F4B63D]/12">
                <Vote className="h-5 w-5 text-[#F4B63D]" strokeWidth={2} />
              </span>
              Bình chọn trong lớp
            </h1>
            <p className={cn(mutedClass, 'mt-2.5')}>Quét QR điểm danh, bầu team khác, tự xếp giải theo số phiếu.</p>
          </div>
          {canHost && (
            <ActionButton onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" strokeWidth={2.2} /> Tạo lớp
            </ActionButton>
          )}
        </div>

        {tabs.length > 1 && <SegToggle className="mb-6" value={tab} onChange={setTab} options={tabs} />}

        {loadError && (
          <div className="mb-6 rounded-[18px] border border-[#EF4444]/25 bg-[#EF4444]/[0.06] px-6 py-4 text-[15px] text-[#B91C1C]">
            {loadError}
          </div>
        )}

        {!data && !loadError ? (
          <div className="py-24 text-center text-[15px] text-[#9CA3AF]">Đang tải...</div>
        ) : data ? (
          <div className="space-y-6">
            {live.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
                  Đang diễn ra
                </h2>
                {live.map((c) => {
                  const mine = tab === 'attended' ? myLiveStatus(c) : hostLiveStatus(c);
                  const urgent = tab === 'attended' && !!(mine as { urgent?: boolean } | null)?.urgent;
                  return (
                    <Link
                      key={c.id}
                      href={hrefFor(c)}
                      className={cn(
                        cardClass,
                        'block !p-5 transition-all hover:-translate-y-0.5 hover:border-[#F4B63D]/60',
                        urgent && 'border-[#F4B63D]',
                      )}
                    >
                      {/* Tên lớp xuống dòng (không cắt "B2 Kỹ n…") — trên điện thoại tên là thứ phân biệt các lớp. */}
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1 text-[18px] font-semibold leading-snug text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                          {c.title}
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#6B7280] dark:text-gray-400">
                        <span>
                          {c.ownerName} · {formatDateTime(c.createdAt)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> {c.attendeeCount}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        {mine ? <Chip tone={mine.tone}>{mine.label}</Chip> : <span />}
                        <span className="flex items-center gap-1 text-[14px] font-semibold text-[#8A6410] dark:text-[#F4B63D]">
                          {tab === 'attended' ? (urgent ? 'Bầu ngay' : 'Mở') : c.canManage ? 'Bảng điều khiển' : 'Xem'}
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </section>
            )}

            <section className="space-y-3">
              {past.length > 0 && (
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
                  Đã kết thúc
                </h2>
              )}
              <div className={cn(cardClass, '!p-0 overflow-hidden')}>
                {past.length === 0 && live.length === 0 ? (
                  <p className="px-6 py-12 text-center text-[15px] text-[#6B7280] dark:text-gray-400">
                    {tab === 'attended'
                      ? 'Chưa tham gia lớp nào. Quét mã QR người tổ chức chiếu lên để điểm danh.'
                      : 'Chưa có lớp nào.'}
                  </p>
                ) : past.length === 0 ? (
                  <p className="px-6 py-6 text-[15px] text-[#6B7280] dark:text-gray-400">Chưa có lớp nào đã kết thúc.</p>
                ) : (
                  // Danh sách dòng thay cho bảng: không tràn ngang trên điện thoại, tên lớp xuống dòng được.
                  <ul className="divide-y divide-[#F1F3F6] dark:divide-white/[0.06]">
                    {past.map((c) => {
                      const outcome = pastOutcome(c);
                      return (
                        <li key={c.id}>
                          <Link
                            href={hrefFor(c)}
                            className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-[#F9FAFB] dark:hover:bg-white/[0.03]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-medium leading-snug text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                                {c.title}
                              </div>
                              <div className="mt-0.5 text-[13px] text-[#6B7280] dark:text-gray-400">
                                {c.ownerName} · {formatDateTime(c.createdAt)} · {c.attendeeCount} người
                              </div>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                <Chip tone={outcome.tone}>{outcome.label}</Chip>
                              </div>
                            </div>
                            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#9CA3AF]" />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          </div>
        ) : null}
      </div>

      {creating && <CreateClassDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

type ChipTone = 'gold' | 'green' | 'muted';

function Chip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium',
        tone === 'gold' && 'bg-[#FFF8E7] text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]',
        tone === 'green' && 'bg-[#22C55E]/10 text-[#15803D] dark:text-[#4ADE80]',
        tone === 'muted' && 'bg-[#F3F4F6] text-[#6B7280] dark:bg-white/[0.06] dark:text-gray-400',
      )}
    >
      {children}
    </span>
  );
}

/** Lớp đang mở mình đã tham gia: mình cần làm gì? */
function myLiveStatus(c: VoteClassListItem): { label: string; tone: ChipTone; urgent: boolean } {
  if (c.status === 'CHECKIN') return { label: 'Đã điểm danh · chờ mở vòng 1', tone: 'muted', urgent: false };
  if (!c.openRound) return { label: 'Đang nghỉ giữa các vòng', tone: 'muted', urgent: false };
  if (c.myVoted) return { label: `Đã bầu ${c.openRound.title} · chờ vòng sau`, tone: 'green', urgent: false };
  return { label: `${c.openRound.title} đang mở — bạn chưa bầu`, tone: 'gold', urgent: true };
}

/** Lớp mình tổ chức đang ở bước nào (vòng nào đang bầu). */
function hostLiveStatus(c: VoteClassListItem): { label: string; tone: ChipTone } | null {
  if (c.status === 'CHECKIN') return { label: 'Đang điểm danh', tone: 'muted' };
  if (c.openRound) return { label: `${c.openRound.title} đang bầu`, tone: 'gold' };
  return { label: `Nghỉ sau vòng ${c.roundCount}`, tone: 'muted' };
}

/** Lớp đã kết thúc ra sao: có kết quả / chờ công bố / đóng không bầu. */
function pastOutcome(c: VoteClassListItem): { label: string; tone: ChipTone } {
  if (c.withoutVoting) return { label: 'Đóng lớp, không bầu', tone: 'muted' };
  const rounds = c.roundCount > 1 ? ` · ${c.roundCount} vòng` : '';
  if (c.published) return { label: `Có kết quả${rounds}`, tone: 'green' };
  return { label: `Chờ công bố kết quả${rounds}`, tone: 'gold' };
}

function CreateClassDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [prizes, setPrizes] = useState<string[]>(DEFAULT_PRIZES);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanPrizes = prizes.map((p) => p.trim()).filter(Boolean);
    if (!cleanTitle) return toast.error('Nhập tên lớp');
    if (!cleanPrizes.length) return toast.error('Cần ít nhất 1 giải');
    setSaving(true);
    try {
      const { id } = await createClass(cleanTitle, cleanPrizes);
      router.push(`/dashboard/tools/class-vote/host/${id}`);
    } catch (err) {
      toast.error(voteApiError(err, 'Không tạo được lớp'));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#111827]/50 p-4 backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[22px] border border-[#E8EBEF] bg-white p-7 shadow-[0_24px_48px_rgba(17,24,39,0.18)] dark:border-white/[0.08] dark:bg-[#141821]"
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-[20px] font-semibold text-[#111827] dark:text-white">Tạo lớp mới</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <label className={fieldLabelClass}>Tên lớp / buổi học</label>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="VD: Kỹ năng thuyết trình 03/12"
          className={inputClass}
        />

        <label className={cn(fieldLabelClass, 'mt-5')}>Các giải — nhiều phiếu nhất nhận giải đầu tiên</label>
        <div className="space-y-2">
          {prizes.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-right text-[13px] tabular-nums text-[#9CA3AF]">{i + 1}</span>
              <input
                value={p}
                maxLength={100}
                onChange={(e) => setPrizes((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                className={cn(inputClass, '!h-10')}
              />
              <button
                type="button"
                disabled={prizes.length <= 1}
                onClick={() => setPrizes((prev) => prev.filter((_, j) => j !== i))}
                aria-label="Bỏ giải này"
                className="rounded-lg p-2 text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-30 dark:hover:bg-white/[0.06]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        {prizes.length < MAX_PRIZES && (
          <button
            type="button"
            onClick={() => setPrizes((prev) => [...prev, `Giải ${prev.length + 1}`])}
            className="mt-2 inline-flex items-center gap-1 text-[14px] font-medium text-[#8A6410] hover:underline dark:text-[#F4B63D]"
          >
            <Plus className="h-4 w-4" /> Thêm giải
          </button>
        )}
        <p className="mt-4 text-[13px] text-[#9CA3AF]">Đồng tổ chức thêm sau trong bảng điều khiển (menu ⋯).</p>

        <div className="mt-6 flex gap-3">
          <ActionButton variant="secondary" className="flex-1" onClick={onClose}>
            Hủy
          </ActionButton>
          <ActionButton type="submit" className="flex-1" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Tạo & chiếu QR
          </ActionButton>
        </div>
      </form>
    </div>
  );
}
