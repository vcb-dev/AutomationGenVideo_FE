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
import {
  cardClass,
  fieldLabelClass,
  inputClass,
  mutedClass,
  pageTitleClass,
  tdClass,
  thClass,
  trClass,
} from '@/components/lucky-spin/styles';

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
    tab === 'attended' ? `/dashboard/binh-chon/${c.id}` : `/dashboard/tien-ich/binh-chon/to-chuc/${c.id}`;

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
                {live.map((c) => (
                  <Link
                    key={c.id}
                    href={hrefFor(c)}
                    className={cn(
                      cardClass,
                      'flex flex-wrap items-center gap-4 !p-5 transition-all hover:-translate-y-0.5 hover:border-[#F4B63D]/60',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[18px] font-semibold text-[#111827] dark:text-white">{c.title}</div>
                      <div className="mt-0.5 text-[13px] text-[#6B7280] dark:text-gray-400">
                        {c.ownerName} · {formatDateTime(c.createdAt)}
                      </div>
                    </div>
                    <span className="flex items-center gap-1.5 text-[15px] text-[#6B7280] dark:text-gray-400">
                      <Users className="h-4 w-4" /> {c.attendeeCount}
                    </span>
                    <StatusBadge status={c.status} />
                    <span className="flex items-center gap-1 text-[14px] font-semibold text-[#8A6410] dark:text-[#F4B63D]">
                      {tab === 'attended' ? 'Mở' : c.canManage ? 'Bảng điều khiển' : 'Xem'}
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </Link>
                ))}
              </section>
            )}

            <section className={cn(cardClass, '!p-0 overflow-hidden')}>
              {past.length === 0 && live.length === 0 ? (
                <p className="px-6 py-12 text-center text-[15px] text-[#6B7280] dark:text-gray-400">
                  {tab === 'attended'
                    ? 'Chưa tham gia lớp nào. Quét mã QR người tổ chức chiếu lên để điểm danh.'
                    : 'Chưa có lớp nào.'}
                </p>
              ) : past.length === 0 ? (
                <p className="px-6 py-6 text-[15px] text-[#6B7280] dark:text-gray-400">Chưa có lớp nào đã khoá phiếu.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-0">
                    <thead>
                      <tr>
                        <th className={thClass}>Lớp</th>
                        <th className={thClass}>Tổ chức</th>
                        <th className={thClass}>Ngày</th>
                        <th className={cn(thClass, 'text-right')}>Người</th>
                      </tr>
                    </thead>
                    <tbody>
                      {past.map((c) => (
                        <tr key={c.id} className={trClass}>
                          <td className={tdClass}>
                            <Link href={hrefFor(c)} className="font-medium hover:text-[#8A6410] dark:hover:text-[#F4B63D]">
                              {c.title}
                            </Link>
                          </td>
                          <td className={tdClass}>{c.ownerName}</td>
                          <td className={cn(tdClass, 'whitespace-nowrap text-[#6B7280]')}>{formatDateTime(c.createdAt)}</td>
                          <td className={cn(tdClass, 'text-right tabular-nums')}>{c.attendeeCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : null}
      </div>

      {creating && <CreateClassDialog onClose={() => setCreating(false)} />}
    </div>
  );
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
      router.push(`/dashboard/tien-ich/binh-chon/to-chuc/${id}`);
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
            Huỷ
          </ActionButton>
          <ActionButton type="submit" className="flex-1" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Tạo & chiếu QR
          </ActionButton>
        </div>
      </form>
    </div>
  );
}
