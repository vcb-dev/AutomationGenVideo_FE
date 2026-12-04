'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Minimize2, Trophy } from 'lucide-react';
import { fireConfetti } from '@/lib/lucky-spin/spin-effects';
import type { VoteHostAward } from '@/types/vote-class';

const CONFETTI_Z = 10001; // trên lớp phủ z-[9999]

/**
 * Chiếu bảng tổng kết "N giải đã trao" toàn màn hình (máy chiếu) — khoảnh khắc cả phòng chụp ảnh.
 * Tên lớp + ngày, mỗi giải một ô: tên giải → đội thắng. Esc / nút Thoát để đóng.
 */
export function AwardsSummaryStage({ title, awards, onClose }: { title: string; awards: VoteHostAward[]; onClose: () => void }) {
  const fired = useRef(false);
  const given = awards.filter((a) => a.status === 'AWARDED' && a.winners.length > 0);
  const rest = awards.filter((a) => !given.includes(a));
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
      <div className="flex items-center justify-between gap-4 px-8 py-6">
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
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pb-10">
        <div className="m-auto w-full max-w-6xl">
          <div className="mb-2 flex items-center justify-center gap-4 text-center">
            <Trophy className="h-14 w-14 text-[#F4B63D]" />
            <div className="text-[clamp(40px,5vw,72px)] font-extrabold tracking-[-0.02em]">Chúc mừng các đội! 🎉</div>
          </div>
          <div className="mb-8 text-center text-[clamp(18px,1.8vw,26px)] text-white/55">
            {given.length} giải đã trao{tally.length ? ` · ${tally.map(([team, n]) => `${team} ${n} giải`).join(' · ')}` : ''}
          </div>
          <div className={many ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'grid gap-5 sm:grid-cols-2'}>
            {given.map((a) => (
              <div key={a.id} className="rounded-[24px] border border-[#F4B63D]/30 bg-white/[0.05] px-7 py-6">
                <div className="text-[clamp(18px,1.8vw,26px)] font-semibold text-[#F4B63D] [overflow-wrap:anywhere]">
                  {a.title}
                  {a.target === 'PERSON' && <span className="ml-2 align-middle text-[0.6em] font-medium text-white/45">· Cá nhân</span>}
                </div>
                <div className="mt-2 text-[clamp(28px,3.2vw,52px)] font-extrabold leading-tight [overflow-wrap:anywhere]">
                  {a.winners.join(' & ')}
                </div>
              </div>
            ))}
          </div>
          {/* Giải không trao / chưa trao: nhỏ, xuống cuối — không ngang hàng với đội thắng. */}
          {rest.length > 0 && (
            <div className="mt-6 text-center text-[18px] text-white/35">
              {rest.map((a) => `${a.title} — ${a.status === 'NOT_AWARDED' ? 'không trao' : 'chưa trao'}`).join(' · ')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? null : createPortal(stage, document.body);
}
