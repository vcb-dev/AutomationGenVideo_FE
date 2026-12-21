'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import NewRequestPage from '@/app/dashboard/equipment/new-request/page';
import { apiErrorMessage } from '@/lib/equipment/api-error';
import { BorrowFormContext, BorrowFormMode } from '@/lib/equipment/borrow-form-context';
import {
  QrTicketSession,
  createTicketApi,
  exchangeQrCode,
  formatTicketCountdown,
  getTicketRemainingSeconds,
  loadTicketSession,
  saveTicketSession,
} from '@/lib/equipment/qr-ticket';
import { QR_SESSION_EXPIRED_MESSAGE } from '@/lib/equipment/qr-draft';

/** Trang mở từ mã QR trên máy tính: nằm ngoài /dashboard nên không đòi đăng nhập, chỉ dùng vé tạo phiếu. */
export default function EquipmentQrPage() {
  return (
    <Suspense fallback={<QrMessage text="Đang mở phiếu mượn…" />}>
      <EquipmentQrContent />
    </Suspense>
  );
}

function EquipmentQrContent() {
  const searchParams = useSearchParams();
  const started = useRef(false);
  const [session, setSession] = useState<QrTicketSession | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [error, setError] = useState('');
  const [createdCode, setCreatedCode] = useState('');
  const [formKey, setFormKey] = useState(0);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = searchParams?.get('code');
    const stored = loadTicketSession();
    if (!code) {
      if (stored) {
        setSession(stored);
        setRemainingSeconds(getTicketRemainingSeconds(stored.expiresAt));
      } else {
        setError('Link này thiếu mã hoặc phiên đã hết hạn. Mở "Quét QR tạo phiếu" trên máy tính rồi quét lại.');
      }
      return;
    }
    window.history.replaceState(null, '', '/equipment-qr');
    exchangeQrCode(code)
      .then((fresh) => {
        saveTicketSession(fresh);
        setSession(fresh);
        setRemainingSeconds(getTicketRemainingSeconds(fresh.expiresAt));
      })
      .catch((e: unknown) => {
        // Bấm lại link cũ trong tab còn phiên hợp lệ thì dùng tiếp phiên đó thay vì báo ngõ cụt.
        if (stored) {
          setSession(stored);
          setRemainingSeconds(getTicketRemainingSeconds(stored.expiresAt));
          return;
        }
        setError(apiErrorMessage(e, 'Không mở được phiếu từ mã QR này. Quét lại mã trên máy tính.'));
      });
  }, [searchParams]);

  // Đếm ngược thời hạn phiên QR theo từng giây
  useEffect(() => {
    if (!session) return;
    const tick = () => setRemainingSeconds(getTicketRemainingSeconds(session.expiresAt));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [session]);

  // BE từ chối vé (401) dù đồng hồ còn hạn: coi như hết hạn để banner và nút Gửi khớp với thực tế.
  const [ticketRejected, setTicketRejected] = useState(false);
  const sessionExpired = Boolean(session) && (remainingSeconds <= 0 || ticketRejected);
  const mode = useMemo<BorrowFormMode | null>(
    () =>
      session
        ? {
            api: createTicketApi(session.ticket),
            requester: session.user,
            onCreated: setCreatedCode,
            sessionExpired,
            onSessionRejected: () => setTicketRejected(true),
          }
        : null,
    [session, sessionExpired],
  );

  if (error) return <QrMessage text={error} />;
  if (!mode || !session) return <QrMessage text="Đang mở phiếu mượn…" />;

  if (createdCode) {
    return (
      <QrMessage text={`Đã gửi phiếu ${createdCode}. Phiếu đang chờ duyệt, bạn có thể đóng trang này.`}>
        <button
          type="button"
          onClick={() => {
            const valid = loadTicketSession();
            if (!valid || getTicketRemainingSeconds(valid.expiresAt) <= 0) {
              setSession(null);
              setCreatedCode('');
              setError('Phiên QR đã hết hạn. Hãy mở "Quét QR tạo phiếu" trên máy tính và quét mã mới.');
              return;
            }
            setCreatedCode('');
            setFormKey((k) => k + 1);
          }}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white dark:bg-white dark:text-slate-900"
        >
          Tạo phiếu khác
        </button>
      </QrMessage>
    );
  }

  const isExpired = sessionExpired;
  const isExpiringSoon = remainingSeconds > 0 && remainingSeconds <= 120;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 dark:bg-slate-950">
      <div className="mx-auto mb-4 max-w-6xl">
        {isExpired ? (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800 shadow-xs dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200"
          >
            🚨 {QR_SESSION_EXPIRED_MESSAGE}
          </div>
        ) : (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
              isExpiringSoon
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-950/20 dark:text-emerald-200'
            }`}
          >
            <span>⏱️ Phiên QR điện thoại đang hoạt động (tự động lưu nháp khi bạn nhập)</span>
            <span className="font-mono font-bold">Còn {formatTicketCountdown(remainingSeconds)}</span>
          </div>
        )}
      </div>

      <BorrowFormContext.Provider value={mode}>
        <NewRequestPage key={formKey} />
      </BorrowFormContext.Provider>
    </main>
  );
}

function QrMessage({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-700 shadow-sm dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
        <div className="text-3xl">📱</div>
        <p className="mt-3">{text}</p>
        {children}
      </div>
    </main>
  );
}
