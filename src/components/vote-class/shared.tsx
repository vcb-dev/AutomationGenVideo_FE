'use client';

import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { VoteClassStatus, VoteLateAdd, VoteResultRow } from '@/types/vote-class';

/**
 * Mảnh giao diện dùng chung cho "Bình chọn trong lớp". Theo design system của Vòng quay may mắn
 * (components/lucky-spin/styles.ts): một màu nhấn #F4B63D, còn lại là màu trung tính, có dark mode.
 */

export const HOST_ROLES = ['ADMIN', 'MANAGER', 'LEADER'];

export function canHostVote(roles: readonly string[] | undefined | null): boolean {
  return (roles ?? []).some((r) => HOST_ROLES.includes(r));
}

/** Trên máy dev (localhost) điện thoại không mở được "localhost" — đổi sang IP LAN nếu có cấu hình. */
export function joinOrigin(): string {
  const origin = window.location.origin;
  const lanIp = (process.env.NEXT_PUBLIC_DEV_LAN_IP || '').trim();
  const host = window.location.hostname;
  if (lanIp && (host === 'localhost' || host === '127.0.0.1')) return origin.replace(host, lanIp);
  return origin;
}

const STATUS_LABEL: Record<VoteClassStatus, string> = {
  CHECKIN: 'Đang điểm danh',
  VOTING: 'Đang bầu',
  ENDED: 'Đã khoá phiếu',
};

export function StatusBadge({ status, className }: { status: VoteClassStatus; className?: string }) {
  const live = status !== 'ENDED';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold',
        live
          ? 'bg-[#FFF8E7] text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]'
          : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-white/[0.06] dark:text-gray-400',
        className,
      )}
    >
      {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F4B63D]" />}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Bảng kết quả. `showVotes` (màn người tổ chức) hiện thêm cột số phiếu. */
export function ResultsTable({
  rows,
  showVotes,
  highlightTeam,
}: {
  rows: VoteResultRow[];
  showVotes: boolean;
  highlightTeam?: string | null;
}) {
  if (rows.length === 0) {
    return <p className="text-[15px] text-[#6B7280] dark:text-gray-400">Không có team nào trên phiếu.</p>;
  }
  return (
    <ol className="space-y-2">
      {rows.map((r) => {
        const mine = !!highlightTeam && r.team === highlightTeam;
        return (
          <li
            key={r.team}
            className={cn(
              'flex items-center gap-3 rounded-[14px] border px-4 py-3',
              r.prize
                ? 'border-[#F4B63D]/40 bg-[#FFF8E7] dark:border-[#F4B63D]/25 dark:bg-[#F4B63D]/[0.07]'
                : 'border-[#E8EBEF] bg-white dark:border-white/[0.07] dark:bg-white/[0.02]',
              mine && 'ring-2 ring-[#F4B63D]',
            )}
          >
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold',
                r.prize ? 'bg-[#F4B63D] text-[#111827]' : 'bg-[#F3F4F6] text-[#9CA3AF] dark:bg-white/[0.06]',
              )}
            >
              {r.prize ? r.rank : '–'}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[16px] font-semibold text-[#111827] dark:text-white">
                {r.team}
                {mine && <span className="ml-2 text-[13px] font-medium text-[#8A6410] dark:text-[#F4B63D]">(team bạn)</span>}
              </div>
              <div className="flex items-center gap-1 text-[13px] text-[#6B7280] dark:text-gray-400">
                {r.prize ? (
                  <>
                    <Trophy className="h-3.5 w-3.5 text-[#F4B63D]" />
                    {r.prize}
                    {r.tied && ' · đồng giải'}
                  </>
                ) : (
                  'Không có giải'
                )}
              </div>
            </div>
            {showVotes && typeof r.votes === 'number' && (
              <span className="shrink-0 text-[15px] font-semibold tabular-nums text-[#111827] dark:text-gray-200">
                {r.votes} phiếu
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Dòng công khai "Thêm muộn" dưới bảng kết quả. */
export function LateAddsNote({ items }: { items: VoteLateAdd[] }) {
  if (!items.length) return null;
  return (
    <p className="mt-4 rounded-[14px] bg-[#F9FAFB] px-4 py-3 text-[13px] leading-relaxed text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
      <b className="font-semibold text-[#111827] dark:text-gray-200">Thêm muộn: {items.length} người</b> —{' '}
      {items.map((x) => `${x.fullName} (thêm bởi ${x.addedBy})`).join(', ')}
    </p>
  );
}
