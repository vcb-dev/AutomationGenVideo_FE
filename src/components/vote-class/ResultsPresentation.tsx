'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Minimize2, Trophy } from 'lucide-react';
import { fireConfetti, playApplause, stopApplause } from '@/lib/lucky-spin/spin-effects';
import type { VoteResultRow } from '@/types/vote-class';
import { keepTeamTogether } from './AwardsSummaryStage';


interface PrizeGroup {
  rank: number;
  prize: string;
  teams: VoteResultRow[];
}

/** Gom các team có giải theo hạng (đồng giải đứng chung một bục), xếp từ giải thấp lên giải cao nhất. */
export function revealOrder(rows: VoteResultRow[]): PrizeGroup[] {
  const groups = new Map<number, PrizeGroup>();
  for (const r of rows) {
    if (!r.prize) continue;
    const g = groups.get(r.rank) ?? { rank: r.rank, prize: r.prize, teams: [] };
    g.teams.push(r);
    groups.set(r.rank, g);
  }
  return Array.from(groups.values()).sort((a, b) => b.rank - a.rank);
}

/** Một nhịp trên màn: công bố một giải, hoặc màn "Và … là…" ngay trước giải cao nhất cho hồi hộp. */
type Beat = { kind: 'teaser'; group: PrizeGroup } | { kind: 'reveal'; group: PrizeGroup };

export function revealBeats(groups: PrizeGroup[]): Beat[] {
  return groups.flatMap((g) =>
    g.rank === 1 ? [{ kind: 'teaser' as const, group: g }, { kind: 'reveal' as const, group: g }] : [{ kind: 'reveal' as const, group: g }],
  );
}

const CONFETTI_Z = 10001; // trên lớp phủ trình chiếu z-[9999]

/**
 * Công bố lần lượt từ giải thấp nhất tới giải 1 trên nền tối (giống PresentationStage của Vòng quay).
 * Không hiện số phiếu, không hiện "còn mấy giải" — giữ bất ngờ. Trước giải 1 có màn "Và … là…";
 * giải 1 có pháo giấy + vỗ tay (chỉ một lần). Phím → / Space: tiếp · ←: lùi · Esc: thoát.
 * Hiện xong giải 1 → `onFinished` (công bố cho học viên).
 */
export function ResultsPresentation({
  title,
  rows,
  prizeNames = [],
  onClose,
  onFinished,
  intro,
  cheer = false,
}: {
  title: string;
  rows: VoteResultRow[];
  prizeNames?: string[];
  onClose: () => void;
  onFinished?: () => void;
  /** Slide mở đầu (trao giải: "GIẢI 1/3" + tên giải + "Ai sẽ nhận?") thay cho "Kết quả bình chọn". */
  intro?: { kicker: string; heading: string; sub: string };
  /** Thêm dòng "Chúc mừng …! 👏" dưới đội thắng giải cao nhất. */
  cheer?: boolean;
}) {
  const groups = useMemo(() => revealOrder(rows), [rows]);
  const beats = useMemo(() => revealBeats(groups), [groups]);
  const [step, setStep] = useState(0); // số nhịp đã qua
  const done = step >= beats.length;
  const unawarded = prizeNames.filter((p) => !groups.some((g) => g.prize === p));

  // Ref thay vì dependency: trang hỏi lại BE vài giây một lần làm `rows`/`onFinished` đổi tham chiếu —
  // nếu để trong dependency, pháo giấy + vỗ tay sẽ bắn lại liên tục.
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const firedStep = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setStep((s) => Math.min(s + 1, beats.length));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      stopApplause();
    };
  }, [beats.length, onClose]);

  useEffect(() => {
    if (step <= firedStep.current) {
      firedStep.current = step; // lùi lại: cho phép bắn lại khi tiến lên lần nữa
      return;
    }
    firedStep.current = step;
    const beat = beats[step - 1];
    if (beat?.kind === 'reveal' && beat.group.rank === 1) {
      fireConfetti(3500, CONFETTI_Z);
      playApplause();
    }
    if (step >= beats.length && !finishedRef.current) {
      finishedRef.current = true;
      onFinishedRef.current?.();
    }
  }, [step, beats]);

  const beat = step > 0 ? beats[step - 1] : null;
  const revealedGroups = beats.slice(0, step).filter((b) => b.kind === 'reveal').map((b) => b.group);
  const current = beat?.kind === 'reveal' ? beat.group : null;
  const earlier = (current ? revealedGroups.slice(0, -1) : revealedGroups).slice().reverse();
  const isTop = current?.rank === 1;

  const stage = (
    <div className="fixed inset-0 z-[9999] flex flex-col bg-[#0B0E14] text-white">
      <div className="flex items-center justify-between px-8 py-6">
        <div className="min-w-0 truncate text-[20px] font-semibold text-white/60">{title}</div>
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 text-[14px] font-medium text-white/80 hover:border-white/40 hover:text-white"
        >
          <Minimize2 className="h-4 w-4" /> Thoát (Esc)
        </button>
      </div>

      {/* Vùng giữa cuộn được (min-h-0): nhiều team đồng giải trên máy chiếu 768px không đẩy nút Xong ra ngoài. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 text-center">
        <div className="m-auto flex w-full flex-col items-center py-4">
        {beat?.kind === 'teaser' ? (
          <motion.div key="teaser" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
            <div className="text-[clamp(48px,6vw,88px)] font-bold tracking-[-0.02em] text-white/90">
              Và <span className="text-[#F4B63D]">{beat.group.prize}</span> là…
            </div>
            <div className="mt-6 flex justify-center gap-3">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="h-4 w-4 rounded-full bg-[#F4B63D]"
                  animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25 }}
                />
              ))}
            </div>
          </motion.div>
        ) : current ? (
          <motion.div
            key={current.rank}
            initial={{ opacity: 0, scale: isTop ? 0.6 : 0.85, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: isTop ? 0.8 : 0.5, ease: 'easeOut' }}
          >
            <Trophy
              className={
                current.teams.length > 2
                  ? 'mx-auto h-14 w-14 text-[#F4B63D]'
                  : isTop
                    ? 'mx-auto h-[min(7rem,13vh)] w-[min(7rem,13vh)] text-[#F4B63D]'
                    : 'mx-auto h-16 w-16 text-[#F4B63D]/80'
              }
            />
            <div
              className={
                isTop
                  ? 'mt-[min(1.25rem,2vh)] text-[clamp(32px,min(4.7vw,8vh),64px)] font-extrabold uppercase leading-tight tracking-[0.06em] text-[#F4B63D] [overflow-wrap:anywhere]'
                  : 'mt-[min(1rem,2vh)] text-[clamp(28px,min(3.5vw,6vh),48px)] font-bold uppercase leading-tight tracking-[0.06em] text-[#F4B63D] [overflow-wrap:anywhere]'
              }
            >
              {current.prize}
            </div>
            {current.teams.length > 1 && <div className="mt-1 text-[24px] text-white/50">Đồng giải</div>}
            <div className={current.teams.length > 2 ? 'mt-[min(1.5rem,2.5vh)] flex flex-wrap justify-center gap-4' : 'mt-[min(2rem,3vh)] flex flex-wrap justify-center gap-[min(1.5rem,2.5vh)]'}>
              {current.teams.map((t) => (
                <div
                  key={t.team}
                  className={
                    current.teams.length > 2 ||
                    current.teams.some((x) => x.team.length > 22) ||
                    (current.teams.length === 2 && current.teams.some((x) => x.team.length > 14))
                      ? // Nhiều team đồng giải / tên dài ("Nguyễn Thị … (Team K3)"): thẻ nhỏ lại để cả bục vừa một màn hình 768px.
                        'max-w-[90vw] break-words rounded-[22px] border border-[#F4B63D]/30 bg-white/[0.05] px-8 py-[min(1.25rem,2vh)] font-extrabold leading-tight tracking-[-0.02em] text-[clamp(28px,min(4.5vw,7vh),72px)] [overflow-wrap:break-word]'
                      : 'max-w-[90vw] break-words rounded-[28px] border border-[#F4B63D]/30 bg-white/[0.05] px-[min(3rem,4vw)] py-[min(2rem,3vh)] font-extrabold leading-tight tracking-[-0.02em] text-[clamp(36px,min(7vw,11vh),128px)] [overflow-wrap:break-word]'
                  }
                >
                  {keepTeamTogether(t.team)}
                </div>
              ))}
            </div>
            {cheer && isTop && (
              <div className="mt-[min(2rem,3vh)] text-[clamp(20px,min(2.6vw,4.5vh),40px)] font-semibold text-white/85">
                {/* Đồng giải 3+ người: tên đã nằm trên bục — không lặp lại cả ba tên dài (tràn màn 768px). */}
                {current.teams.length > 2
                  ? 'Chúc mừng tất cả! 👏'
                  : `Chúc mừng ${current.teams.map((t) => keepTeamTogether(t.team)).join(' & ')}! 👏`}
              </div>
            )}
          </motion.div>
        ) : (
          intro ? (
            <div>
              <div className="text-[clamp(20px,2vw,30px)] font-semibold uppercase tracking-[0.12em] text-white/45">{intro.kicker}</div>
              <div className="mt-3 text-[clamp(48px,6.5vw,104px)] font-extrabold leading-tight tracking-[-0.02em] text-[#F4B63D] [overflow-wrap:anywhere]">
                {intro.heading}
              </div>
              <div className="mt-5 text-[clamp(22px,2.4vw,34px)] text-white/70">{intro.sub}</div>
              <div className="mt-6 text-[18px] text-white/35">Bấm → để công bố</div>
            </div>
          ) : (
            <div>
              <div className="text-[64px] font-bold tracking-[-0.02em]">Kết quả bình chọn</div>
              <div className="mt-4 text-[24px] text-white/45">
                {groups.length ? 'Bấm → để bắt đầu công bố' : 'Không có team nào nhận giải'}
              </div>
            </div>
          )
        )}

        {earlier.length > 0 && (
          <div className="mt-10 flex flex-wrap justify-center gap-x-8 gap-y-3">
            {earlier.map((g) => (
              <div key={g.rank} className="text-[26px] text-white/55">
                <span className="font-semibold text-[#F4B63D]/80">{g.prize}:</span>{' '}
                {g.teams.map((t) => t.team).join(' · ')}
              </div>
            ))}
          </div>
        )}
        {done && unawarded.length > 0 && (
          <div className="mt-6 text-[20px] text-white/35">Không có team nào nhận: {unawarded.join(', ')}</div>
        )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-center gap-4 pb-8 pt-3">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(s - 1, 0))}
          aria-label="Lùi lại"
          className="rounded-full border border-white/15 bg-white/[0.06] p-3.5 hover:bg-white/15 disabled:opacity-25"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        {done && groups.length > 0 ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-[14px] bg-[#F4B63D] px-6 py-3 text-[16px] font-semibold text-[#111827] hover:bg-[#E9A616]"
          >
            Xong
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(s + 1, beats.length))}
            aria-label="Tiếp theo"
            className="rounded-full bg-[#F4B63D] p-3.5 text-[#111827] hover:bg-[#E9A616]"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );

  // Gắn thẳng vào <body>: nằm trong <main> thì bị stacking context của layout giới hạn — thanh menu
  // dashboard (z-[1000]) ló ra mép trên màn chiếu.
  return typeof document === 'undefined' ? null : createPortal(stage, document.body);
}
