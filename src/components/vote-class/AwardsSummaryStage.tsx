'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Minimize2, Trophy } from 'lucide-react';
import { fireConfetti } from '@/lib/lucky-spin/spin-effects';
import type { VoteHostAward } from '@/types/vote-class';

const CONFETTI_Z = 10001; // trên lớp phủ z-[9999]

/** "Tên (Team K2)": không ngắt dòng giữa "(Team" và "K2)" trên màn chiếu. */
export const keepTeamTogether = (s: string) => s.replace(/\(([^)]*)\)/g, (m) => m.replace(/ /g, '\u00A0'));

/**
 * Chiếu bảng tổng kết "N giải đã trao" toàn màn hình (máy chiếu) — khoảnh khắc cả phòng chụp ảnh.
 * Tên lớp + ngày, mỗi giải một ô: tên giải → đội thắng. Esc / nút Thoát để đóng.
 */
export function AwardsSummaryStage({ title, awards, onClose }: { title: string; awards: VoteHostAward[]; onClose: () => void }) {
  const fired = useRef(false);
  // Màn chiếu cả phòng: chỉ giải ĐÃ công bố mới hiện người/đội thắng — giải chưa công bố không được lộ ở đây.
  const given = awards.filter((a) => a.status === 'AWARDED' && a.winners.length > 0 && !!a.publishedAt);
  const rest = awards.filter((a) => !given.includes(a));
  const hasPerson = given.some((a) => a.target === 'PERSON');
  const hasTeam = given.some((a) => a.target !== 'PERSON');
  // Mỗi đội nhận mấy giải (đồng giải: mỗi đội đều được tính) — chỉ giải đội; giải cá nhân trao cho người.
  const tally = Object.entries(
    given
      .filter((a) => a.target !== 'PERSON')
      .flatMap((a) => a.winners)
      .reduce<Record<string, number>>((m, t) => ({ ...m, [t]: (m[t] ?? 0) + 1 }), {}),
  ).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!fired.current) {
      fired.current = true;
      fireConfetti(3000, CONFETTI_Z);
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const many = awards.length > 4;
  const stage = (
    <div role="dialog" aria-modal="true" aria-label={`Tổng kết: ${given.length} giải đã trao`} className="fixed inset-0 z-[9999] flex flex-col bg-[#0B0E14] text-white">
      <div className="flex items-center justify-between gap-4 px-8 py-[min(1.5rem,2.5vh)]">
        <div className="min-w-0">
          <div className="truncate text-[20px] font-semibold text-white/60">{title}</div>
          <div className="text-[15px] text-white/35">{new Date().toLocaleDateString('vi-VN')}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 text-[14px] font-medium text-white/80 hover:border-white/40 hover:text-white"
        >
          <Minimize2 className="h-4 w-4" /> Thoát (Esc)
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pb-[min(2.5rem,4vh)]">
        <div className="m-auto w-full max-w-6xl">
          <div className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
            <Trophy className="h-[min(3.5rem,7vh)] w-[min(3.5rem,7vh)] shrink-0 text-[#F4B63D]" />
            <div className="text-[clamp(26px,min(4.6vw,6.5vh),72px)] font-extrabold leading-tight tracking-[-0.02em]">
              {hasPerson && hasTeam ? 'Chúc mừng các đội và cá nhân! 🎉' : hasPerson ? 'Chúc mừng các bạn! 🎉' : 'Chúc mừng các đội! 🎉'}
            </div>
          </div>
          <div className="mb-[min(1.5rem,2.5vh)] text-center text-[clamp(16px,min(1.8vw,3vh),26px)] text-white/55">
            {given.length} giải đã trao
            {tally.length ? ` · ${hasPerson ? 'Giải đội: ' : ''}${tally.map(([team, n]) => `${team} ${n} giải`).join(' · ')}` : ''}
          </div>
          <div className={many ? 'grid gap-[min(0.75rem,1.5vh)] sm:grid-cols-2 lg:grid-cols-3' : 'grid gap-[min(1rem,2vh)] sm:grid-cols-2'}>
            {given.map((a) => (
              <div key={a.id} className="rounded-[24px] border border-[#F4B63D]/30 bg-white/[0.05] px-6 py-[min(1.25rem,2vh)]">
                <div className="text-[clamp(16px,min(1.8vw,3vh),26px)] font-semibold text-[#F4B63D] [overflow-wrap:anywhere]">
                  {a.title}
                  {a.target === 'PERSON' && <span className="ml-2 align-middle text-[0.6em] font-medium text-white/45">· Cá nhân</span>}
                </div>
                <div className="mt-1 text-[clamp(20px,min(3vw,4.8vh),52px)] font-extrabold leading-tight [overflow-wrap:break-word]">
                  {a.winners.map(keepTeamTogether).join(' & ')}
                </div>
              </div>
            ))}
          </div>
          {/* Giải không trao / chưa trao: nhỏ, xuống cuối — không ngang hàng với đội thắng. */}
          {rest.length > 0 && (
            <div className="mt-[min(1.5rem,2.5vh)] text-center text-[clamp(14px,2.3vh,18px)] text-white/45">
              {rest
                .map(
                  (a) =>
                    `${a.title} — ${
                      a.status === 'NOT_AWARDED' ? 'không trao' : a.status === 'AWARDED' && !a.publishedAt ? 'chưa công bố' : 'chưa trao'
                    }`,
                )
                .join(' · ')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? null : createPortal(stage, document.body);
}
