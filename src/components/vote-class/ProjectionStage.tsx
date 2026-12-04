'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minimize2 } from 'lucide-react';
import type { VoteHostView } from '@/types/vote-class';

/**
 * Chế độ chiếu lên máy chiếu: chỉ QR + con số, nền tối, đọc được từ cuối phòng.
 * KHÔNG có tên người, không có nút xoá, không có số phiếu — khán giả không cần (và không nên) thấy.
 * Thanh điều khiển nhỏ góc dưới phải tự ẩn sau 3 giây không rê chuột.
 */
export function ProjectionStage({
  view,
  qrDataUrl,
  primaryLabel,
  onPrimary,
  onPresent,
  onClose,
}: {
  view: VoteHostView;
  qrDataUrl: string;
  primaryLabel: string | null;
  onPrimary: () => void;
  /** Lớp đã kết thúc và có giải: chuyển thẳng sang trình chiếu kết quả. */
  onPresent?: () => void;
  onClose: () => void;
}) {
  const [barVisible, setBarVisible] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const show = () => {
      setBarVisible(true);
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setBarVisible(false), 3000);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    show();
    window.addEventListener('mousemove', show);
    window.addEventListener('touchstart', show);
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(hideTimer.current);
      window.removeEventListener('mousemove', show);
      window.removeEventListener('touchstart', show);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  const { attended } = view.progress;
  const openRound = view.rounds.find((r) => r.id === view.openRoundId) ?? null;
  // Vòng mở gần nhất (theo lúc mở) — không lấy giải đặt sẵn chưa mở ở cuối danh sách.
  const lastRound =
    view.rounds
      .filter((r) => r.openedAt)
      .sort((a, b) => (a.openedAt! < b.openedAt! ? -1 : 1))
      .pop() ?? null;
  const awards = view.mode === 'AWARDS';
  const voted = openRound?.voted ?? 0;
  const roundAttended = openRound?.attended ?? attended;
  const pct = roundAttended ? Math.round((voted / roundAttended) * 100) : 0;

  // Gắn thẳng vào <body> để phủ kín cả thanh menu dashboard (xem ResultsPresentation).
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex flex-col bg-[#0B0E14] px-10 py-8 text-white">
      <div className="truncate text-[28px] font-semibold tracking-[-0.01em] text-white/70">{view.title}</div>

      {view.status === 'CHECKIN' ? (
        <div className="flex flex-1 items-center justify-center gap-16">
          <div className="rounded-[28px] bg-white p-5">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="Mã QR điểm danh" className="h-[68vh] w-[68vh] max-w-[52vw] object-contain" />
            ) : (
              <div className="h-[68vh] w-[68vh] max-w-[52vw]" />
            )}
          </div>
          <div>
            <div className="text-[clamp(96px,12vw,180px)] font-bold leading-none tracking-[-0.03em] text-[#F4B63D]">
              {attended}
            </div>
            <div className="mt-3 text-[32px] text-white/55">đã điểm danh</div>
            <div className="mt-12 text-[26px] text-white/80">Mở camera điện thoại để quét</div>
            <div className="mt-2 text-[20px] text-white/40">Đăng nhập tài khoản của bạn</div>
          </div>
        </div>
      ) : !openRound ? (
        // Vòng vừa kết thúc / nghỉ giữa vòng / lớp kết thúc (kể cả do thiết bị khác bấm): máy chiếu không được
        // tiếp tục bảo cả lớp "mở điện thoại để bầu".
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="text-[clamp(56px,7vw,104px)] font-bold tracking-[-0.02em]">
            {!lastRound ? 'Lớp đã đóng' : `${awards ? 'Đã chốt phiếu' : 'Đã kết thúc'} ${lastRound.title}`}
          </div>
          <div className="mt-5 text-[30px] text-white/55">
            {!lastRound
              ? 'Lớp này không có bầu chọn'
              : `${lastRound.voted} / ${lastRound.attended} người đã bầu · ${
                  view.status === 'ENDED' ? 'lớp đã kết thúc' : awards ? 'chờ giải tiếp theo' : 'chờ vòng tiếp theo'
                }`}
          </div>
          {onPresent && (
            <button
              type="button"
              onClick={onPresent}
              className="mt-12 rounded-[16px] bg-[#F4B63D] px-8 py-4 text-[20px] font-semibold text-[#111827] hover:bg-[#E9A616]"
            >
              Trình chiếu kết quả
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center">
          <div className="text-[clamp(96px,14vw,200px)] font-bold leading-none tracking-[-0.03em]">
            <span className="text-[#F4B63D]">{voted}</span>
            <span className="text-white/30"> / {roundAttended}</span>
          </div>
          <div className="mt-4 text-[34px] text-white/55">đã bầu · {openRound.title}</div>
          <div className="mt-10 h-4 w-[60vw] overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#F4B63D] transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-12 text-[30px] text-white/80">Mở điện thoại để bầu chọn</div>
          <div className="mt-2 text-[20px] text-white/40">Số phiếu từng team được giữ kín tới khi công bố</div>
        </div>
      )}

      <div
        className={`fixed bottom-6 right-6 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.08] p-2 backdrop-blur transition-opacity duration-300 ${
          barVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {primaryLabel && (
          <button
            type="button"
            onClick={onPrimary}
            className="rounded-xl bg-[#F4B63D] px-4 py-2.5 text-[14px] font-semibold text-[#111827] hover:bg-[#E9A616]"
          >
            {primaryLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          title="Thoát chế độ chiếu (Esc)"
          className="flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-[14px] text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Minimize2 className="h-4 w-4" /> Thoát
        </button>
      </div>
    </div>,
    document.body,
  );
}
