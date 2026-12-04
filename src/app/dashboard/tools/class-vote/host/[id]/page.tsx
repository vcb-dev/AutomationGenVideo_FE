'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  MoreHorizontal,
  Power,
  Presentation,
  RefreshCw,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildJoinUrl,
  endClass,
  endRound,
  fetchHostView,
  publishRound,
  removeAttendee,
  rotateQr,
  updateAttendeeTeam,
  voteApiError,
} from '@/lib/vote-class/api';
import { usePoll } from '@/lib/vote-class/use-poll';
import type { VoteAttendee, VoteHostView } from '@/types/vote-class';
import { joinOrigin, LateAddsNote, ResultsTable, StatusBadge } from '@/components/vote-class/shared';
import { ResultsPresentation } from '@/components/vote-class/ResultsPresentation';
import { ProjectionStage } from '@/components/vote-class/ProjectionStage';
import { AddPersonDialog, CoHostsDialog, OpenRoundDialog, PersonDialog } from '@/components/vote-class/HostDialogs';
import { ActionButton } from '@/components/lucky-spin/ActionButton';
import { ConfirmDialog } from '@/components/lucky-spin/ConfirmDialog';
import { cardClass, cardTitleClass, counterLabelClass } from '@/components/lucky-spin/styles';

const QR_OPTIONS = { width: 720, margin: 1, color: { dark: '#0B0E14', light: '#ffffff' }, errorCorrectionLevel: 'M' as const };

type HostRound = VoteHostView['rounds'][number];
type Pending =
  | { kind: 'endRound' }
  | { kind: 'end' }
  | { kind: 'publish'; round: HostRound }
  | { kind: 'remove'; attendee: VoteAttendee }
  | null;
type DialogState = 'add' | 'cohosts' | 'round' | { person: VoteAttendee } | null;

const roundHasPrizes = (r: HostRound | null | undefined) => !!r?.results?.some((x) => x.prize);

export default function VoteHostPage() {
  const { id } = useParams<{ id: string }>();
  const [stopPoll, setStopPoll] = useState(false);
  const fetcher = useCallback((signal: AbortSignal) => fetchHostView(id, signal), [id]);
  const { data: view, error, offline, refresh, runAction } = usePoll<VoteHostView>(fetcher, stopPoll);

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [projecting, setProjecting] = useState(false);
  /** Vòng đang trình chiếu kết quả (null = không trình chiếu). */
  const [presentingId, setPresentingId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Lớp đã kết thúc và mọi vòng đã công bố: không còn gì thay đổi, thôi hỏi lại.
  useEffect(() => {
    setStopPoll(!!view && view.status === 'ENDED' && view.rounds.every((r) => r.publishedAt));
  }, [view]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const cancelPending = useCallback(() => setPending(null), []);

  const qrToken = view?.qrToken ?? null;
  useEffect(() => {
    if (!qrToken) {
      setQrDataUrl('');
      setJoinUrl('');
      return;
    }
    let cancelled = false;
    const url = buildJoinUrl(joinOrigin(), id, qrToken);
    QRCode.toDataURL(url, QR_OPTIONS)
      .then((d) => {
        if (cancelled) return;
        setJoinUrl(url);
        setQrDataUrl(d);
      })
      .catch(() => !cancelled && setQrDataUrl(''));
    return () => {
      cancelled = true;
    };
  }, [id, qrToken]);

  const act = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await runAction(action);
      if (success) toast.success(success);
      return true;
    } catch (err) {
      const msg = voteApiError(err, 'Thao tác không thành công');
      // Người tổ chức khác vừa bấm cùng thao tác (BE báo "tải lại trang"): runAction đã tải lại màn hình,
      // nên chỉ báo nhẹ — toast đỏ bảo tải lại trang trong khi màn đã đúng làm người dùng hoang mang.
      if (/tải lại trang/i.test(msg)) toast('Người tổ chức khác vừa thao tác — màn hình đã cập nhật');
      else toast.error(msg);
      return false;
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    if (pending.kind === 'endRound') await act(() => endRound(id), 'Đã kết thúc vòng — xem kết quả bên dưới');
    else if (pending.kind === 'end') {
      await act(() => endClass(id), view?.status === 'CHECKIN' ? 'Đã đóng lớp (không bầu)' : 'Đã kết thúc lớp');
    } else if (pending.kind === 'publish') {
      const r = pending.round;
      await act(() => publishRound(id, r.id), `Đã công bố kết quả ${r.title} cho học viên`);
    } else if (pending.kind === 'remove') {
      const a = pending.attendee;
      await act(() => removeAttendee(id, a.id), `Đã xoá ${a.fullName} khỏi danh sách`);
    }
  };

  const onPresentationFinished = useCallback(
    (roundId: string) => {
      publishRound(id, roundId)
        .then(() => refresh())
        .catch((err) => toast.error(voteApiError(err, 'Chưa công bố được cho học viên')));
    },
    [id, refresh],
  );

  if (!view) {
    return (
      <Shell>
        <BackLink />
        {error ? (
          <div className="mt-4 rounded-[18px] border border-[#EF4444]/25 bg-[#EF4444]/[0.06] px-6 py-4 text-[15px] text-[#B91C1C]">{error}</div>
        ) : (
          <div className="py-24 text-center text-[15px] text-[#9CA3AF]">Đang tải lớp...</div>
        )}
      </Shell>
    );
  }

  const manage = view.canManage;
  const rounds = view.rounds;
  const openRound = rounds.find((r) => r.id === view.openRoundId) ?? null;
  const lastRound = rounds.length ? rounds[rounds.length - 1] : null;
  const nextNumber = (lastRound?.number ?? 0) + 1;
  const endedRounds = rounds.filter((r) => r.endedAt);
  const presentingRound = rounds.find((r) => r.id === presentingId) ?? null;
  const unconfirmed = view.attendees.filter((a) => a.selfDeclared);
  const teamCount = new Set(view.attendees.map((a) => a.teamName ?? '')).size;
  // Chặn sẵn ở nút (kèm lý do) thay vì để bấm rồi mới báo lỗi.
  const startBlocker =
    unconfirmed.length > 0
      ? `Còn ${unconfirmed.length} người chờ xác nhận team`
      : teamCount < 2
        ? 'Cần người của ít nhất 2 team có mặt'
        : null;
  const primary =
    !manage
      ? null
      : view.status === 'CHECKIN'
        ? {
            label: 'Bắt đầu vòng 1',
            hint: startBlocker ?? 'Danh sách sẽ khoá — người đến sau phải được thêm tay',
            blocked: !!startBlocker,
            onClick: () => setDialog('round'),
          }
        : view.status === 'VOTING'
          ? openRound
            ? {
                label: `Kết thúc ${openRound.title}`,
                hint: 'Khoá phiếu vòng này và ra kết quả vòng — lớp vẫn mở cho vòng sau',
                blocked: false,
                onClick: () => setPending({ kind: 'endRound' }),
              }
            : {
                label: `Mở vòng ${nextNumber}`,
                hint: 'Học viên tự thấy phiếu mới, không phải quét lại QR',
                blocked: false,
                onClick: () => setDialog('round'),
              }
          : null;

  const openPresentation = (r: HostRound) => setPresentingId(r.id);

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <BackLink />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 text-[26px] font-bold tracking-[-0.02em] text-[#111827] [overflow-wrap:anywhere] sm:text-[30px] dark:text-white">
              {view.title}
            </h1>
            {view.status === 'VOTING' && !openRound ? (
              // Giữa hai vòng không ai bầu được — nhãn "Đang bầu" sẽ sai.
              <span className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[13px] font-medium text-[#6B7280] dark:bg-white/[0.06] dark:text-gray-400">
                Nghỉ giữa các vòng
              </span>
            ) : (
              <StatusBadge status={view.status} />
            )}
            {openRound && (
              <span className="rounded-full bg-[#FFF8E7] px-3 py-1 text-[13px] font-semibold text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]">
                {openRound.title} đang bầu
              </span>
            )}
          </div>
          <p className="mt-1 text-[14px] text-[#6B7280] dark:text-gray-400">
            {view.ownerName}
            {view.coHosts.length > 0 && ` · cùng ${view.coHosts.map((c) => c.fullName).join(', ')}`} · {view.prizeNames.join(' · ')}
          </p>
        </div>

        {/* ml-auto: khi xuống dòng trên điện thoại vẫn bám mép phải → menu ⋯ (neo right-0) không tràn mép trái. */}
        <div className="ml-auto flex items-center gap-2">
          {offline && (
            <span className="flex items-center gap-1.5 rounded-full bg-[#FFF8E7] px-3 py-1.5 text-[13px] text-[#8A6410]">
              <WifiOff className="h-3.5 w-3.5" /> Mất kết nối — đang thử lại
            </span>
          )}
          {manage && view.status !== 'ENDED' && (
            <ActionButton variant="secondary" onClick={() => setProjecting(true)}>
              <Maximize2 className="h-4 w-4" /> Chiếu
            </ActionButton>
          )}
          {/* Lớp đã kết thúc không còn thao tác nào trong menu → không hiện nút ⋯ (mở ra ô trống). */}
          {manage && view.status !== 'ENDED' && (
            <div className="relative">
              <ActionButton variant="secondary" className="!px-3" aria-label="Thêm thao tác" onClick={() => setMenuOpen((o) => !o)}>
                <MoreHorizontal className="h-5 w-5" />
              </ActionButton>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-[14px] border border-[#E8EBEF] bg-white py-1 shadow-[0_12px_32px_rgba(17,24,39,0.12)] dark:border-white/[0.08] dark:bg-[#141821]">
                    {view.status === 'CHECKIN' && (
                      <MenuItem
                        icon={<RefreshCw className="h-4 w-4" />}
                        label="Đổi mã QR"
                        onClick={() => {
                          setMenuOpen(false);
                          act(() => rotateQr(id), 'Đã đổi mã QR — mã cũ không dùng được nữa');
                        }}
                      />
                    )}
                    {joinUrl && (
                      <MenuItem
                        icon={<Copy className="h-4 w-4" />}
                        label="Chép link điểm danh"
                        onClick={() => {
                          setMenuOpen(false);
                          navigator.clipboard?.writeText(joinUrl).then(() => toast.success('Đã chép link'), () => toast.error('Không chép được'));
                        }}
                      />
                    )}
                    {view.canEditCoHosts && (
                      <MenuItem
                        icon={<Users className="h-4 w-4" />}
                        label={`Đồng tổ chức (${view.coHosts.length})`}
                        onClick={() => {
                          setMenuOpen(false);
                          setDialog('cohosts');
                        }}
                      />
                    )}
                    <MenuItem
                      icon={<Power className="h-4 w-4" />}
                      label={view.status === 'CHECKIN' ? 'Đóng lớp (không bầu)' : 'Kết thúc lớp'}
                      danger
                      onClick={() => {
                        setMenuOpen(false);
                        setPending({ kind: 'end' });
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {!manage && (
        <div className="flex items-center gap-2.5 rounded-[18px] border border-[#E8EBEF] bg-white px-5 py-3.5 text-[15px] text-[#6B7280] dark:border-white/[0.07] dark:bg-[#141821] dark:text-gray-400">
          <Eye className="h-4 w-4" /> Chế độ chỉ xem — lớp của {view.ownerName}. Bạn không điều khiển được lớp này.
        </div>
      )}

      {view.status === 'CHECKIN' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {/* Trên điện thoại (dùng làm điều khiển từ xa) danh sách người lên trước, QR xuống dưới. */}
          <section className={cn(cardClass, 'order-2 flex flex-col items-center text-center lg:order-1')}>
            {manage ? (
              <>
                <div className="w-full max-w-[min(45vh,460px)] rounded-[18px] border border-[#E8EBEF] bg-white p-3 dark:border-white/10">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrDataUrl} alt="Mã QR điểm danh" className="aspect-square w-full" />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-[#9CA3AF]" />
                    </div>
                  )}
                </div>
                <p className="mt-4 text-[15px] text-[#6B7280] dark:text-gray-400">Học viên mở camera điện thoại quét mã, đăng nhập tài khoản của mình.</p>
                <p className="mt-1 text-[13px] text-[#9CA3AF]">
                  Điểm danh một lần cho cả buổi — các vòng bầu sau không phải quét lại. Bấm “Chiếu” để phóng to mã lên máy chiếu.
                </p>
              </>
            ) : (
              <p className="py-16 text-[15px] text-[#9CA3AF]">Mã QR chỉ hiện với người tổ chức lớp.</p>
            )}
          </section>

          <section className={cn(cardClass, 'order-1 lg:order-2')}>
            <div className="mb-4 flex flex-wrap items-baseline gap-2.5">
              <span className="text-[44px] font-bold leading-none tracking-[-0.02em] text-[#F4B63D]">{view.progress.attended}</span>
              <span className={counterLabelClass}>đã điểm danh · {teamCount} team</span>
              {manage && (
                <ActionButton variant="secondary" className="ml-auto !h-9 !px-3 !text-[13px]" onClick={() => setDialog('add')}>
                  <UserPlus className="h-4 w-4" /> Thêm người
                </ActionButton>
              )}
            </div>

            {unconfirmed.length > 0 && (
              <div className="mb-4 rounded-[14px] border border-[#F4B63D]/40 bg-[#FFF8E7] p-3.5 dark:border-[#F4B63D]/25 dark:bg-[#F4B63D]/[0.07]">
                <div className="mb-2 text-[14px] font-semibold text-[#8A6410] dark:text-[#F4B63D]">
                  Chờ xác nhận team ({unconfirmed.length}) — phải xác nhận trước khi bắt đầu bầu
                </div>
                <div className="space-y-2">
                  {unconfirmed.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-white px-3 py-2 dark:bg-white/[0.04]">
                      <span className="min-w-0 flex-1 text-[14px] text-[#111827] [overflow-wrap:anywhere] dark:text-gray-100">
                        <b className="font-semibold">{a.fullName}</b> tự chọn <b className="font-semibold">{a.teamName}</b>
                      </span>
                      {manage && (
                        <>
                          <button
                            type="button"
                            disabled={busy || !a.teamName}
                            onClick={() =>
                              a.teamName && act(() => updateAttendeeTeam(id, a.id, a.teamName!), `Đã xác nhận ${a.fullName}: ${a.teamName}`)
                            }
                            className="h-9 rounded-[10px] bg-[#F4B63D] px-3 text-[13px] font-semibold text-[#111827] hover:bg-[#E9A616] disabled:opacity-50"
                          >
                            Xác nhận
                          </button>
                          <button
                            type="button"
                            onClick={() => setDialog({ person: a })}
                            className="h-9 rounded-[10px] border border-[#D6DAE1] px-3 text-[13px] font-medium text-[#374151] hover:border-[#C3C9D2] dark:border-white/[0.09] dark:text-gray-300"
                          >
                            Đổi team / xoá
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <TeamGroups attendees={view.attendees.filter((a) => !a.selfDeclared)} onPick={(a) => setDialog({ person: a })} />
          </section>
        </div>
      )}

      {view.status === 'VOTING' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {openRound ? (
            <section className={cardClass}>
              <h2 className={cardTitleClass}>{openRound.title} · đang bầu</h2>
              <div className="mt-4 text-[64px] font-bold leading-none tracking-[-0.03em]">
                <span className="text-[#F4B63D]">{openRound.voted}</span>
                <span className="text-[32px] text-[#9CA3AF]"> / {view.progress.attended}</span>
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-[#F4B63D] transition-all duration-700"
                  style={{ width: `${view.progress.attended ? (openRound.voted / view.progress.attended) * 100 : 0}%` }}
                />
              </div>
              <p className="mt-3 text-[14px] text-[#6B7280] dark:text-gray-400">
                Chỉ hiện tổng số — không ai thấy ai đã/chưa bầu. Số phiếu từng team giữ kín tới khi kết thúc vòng.
              </p>
              <div className="mt-5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
                Team trên phiếu vòng này ({openRound.candidateTeams.length})
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {openRound.candidateTeams.map((t) => (
                  <span key={t} className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[13px] font-medium text-[#374151] dark:bg-white/[0.06] dark:text-gray-300">
                    {t}
                  </span>
                ))}
              </div>
            </section>
          ) : (
            <section className={cardClass}>
              <h2 className={cardTitleClass}>Đang nghỉ giữa các vòng</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#6B7280] dark:text-gray-400">
                {lastRound ? `${lastRound.title} đã kết thúc. ` : ''}
                Trình chiếu / công bố kết quả ở danh sách vòng bên dưới, rồi bấm <b className="text-[#111827] dark:text-white">Mở vòng {nextNumber}</b>{' '}
                khi sẵn sàng — học viên vẫn ở trong lớp và tự thấy phiếu mới.
              </p>
              <p className="mt-3 text-[13px] text-[#9CA3AF]">Xong cả buổi thì bấm “Kết thúc lớp”.</p>
            </section>
          )}

          <section className={cardClass}>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className={cardTitleClass}>Người trong lớp ({view.progress.attended})</h2>
              {manage && (
                <ActionButton
                  variant="secondary"
                  className="ml-auto !h-9 !px-3 !text-[13px]"
                  disabled={(view.lateAddsLeft ?? 0) <= 0}
                  onClick={() => setDialog('add')}
                >
                  <UserPlus className="h-4 w-4" />
                  {(view.lateAddsLeft ?? 0) > 0 ? `Thêm người đến muộn · còn ${view.lateAddsLeft} lượt` : 'Đã dùng hết 3 lượt thêm muộn'}
                </ActionButton>
              )}
            </div>
            <TeamGroups attendees={view.attendees} onPick={(a) => setDialog({ person: a })} />
          </section>
        </div>
      )}

      {view.status === 'ENDED' && (
        <section className={cardClass}>
          <h2 className={cardTitleClass}>Đã kết thúc lớp</h2>
          <p className="mt-1 text-[15px] text-[#6B7280] dark:text-gray-400">
            {rounds.length === 0
              ? 'Lớp đã đóng trước khi bắt đầu bầu — không có kết quả.'
              : `${rounds.length} vòng bầu · ${view.progress.attended} người trong lớp. Kết quả từng vòng ở bên dưới.`}
          </p>
        </section>
      )}

      {endedRounds.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
            Kết quả các vòng ({endedRounds.length})
          </h2>
          {endedRounds
            .slice()
            .reverse()
            .map((r) => (
              <RoundCard
                key={r.id}
                round={r}
                attended={view.progress.attended}
                manage={manage}
                lateAdds={view.lateAdds}
                onPresent={() => openPresentation(r)}
                onPublish={() => setPending({ kind: 'publish', round: r })}
              />
            ))}
        </section>
      )}

      {primary && (
        <div className="sticky bottom-0 z-30 -mx-2 mt-2 flex flex-wrap items-center justify-end gap-4 border-t border-[#E8EBEF] bg-[#F8FAFC]/95 px-2 py-4 backdrop-blur sm:-mx-6 sm:px-6 dark:border-white/[0.07] dark:bg-[#0B0E14]/95">
          <span
            className={cn(
              'text-[13px] sm:block',
              primary.blocked ? 'block w-full text-[#8A6410] sm:w-auto dark:text-[#F4B63D]' : 'hidden text-[#6B7280] dark:text-gray-400',
            )}
          >
            {primary.hint}
          </span>
          {/* Đóng lớp khi chưa bầu (mở nhầm / buổi huỷ) / kết thúc cả buổi: để ngay cạnh, khỏi phải đoán mở menu ⋯. */}
          <ActionButton
            variant="secondary"
            disabled={busy}
            onClick={() => setPending({ kind: 'end' })}
            className="w-full !text-[#DC2626] sm:w-auto"
          >
            {view.status === 'CHECKIN' ? 'Đóng lớp (không bầu)' : 'Kết thúc lớp'}
          </ActionButton>
          <ActionButton disabled={busy || primary.blocked} onClick={primary.onClick} className="w-full sm:w-auto">
            {primary.label}
          </ActionButton>
        </div>
      )}

      {projecting && (
        <ProjectionStage
          view={view}
          qrDataUrl={qrDataUrl}
          primaryLabel={primary && !primary.blocked ? primary.label : null}
          onPrimary={() => {
            setProjecting(false);
            primary?.onClick();
          }}
          onPresent={
            lastRound && lastRound.endedAt && roundHasPrizes(lastRound)
              ? () => {
                  setProjecting(false);
                  openPresentation(lastRound);
                }
              : undefined
          }
          onClose={() => setProjecting(false)}
        />
      )}

      {presentingRound?.results && (
        <ResultsPresentation
          title={`${view.title} · ${presentingRound.title}`}
          rows={presentingRound.results}
          prizeNames={view.prizeNames}
          onClose={() => setPresentingId(null)}
          // Chỉ tự công bố khi trình chiếu trên màn lớn (máy chiếu). Bấm trên điện thoại thì máy chiếu không
          // hiện gì — tự công bố lúc đó là lộ kết quả cho học viên trước khi cả lớp được xem.
          onFinished={
            manage && !presentingRound.publishedAt && window.innerWidth >= 1024
              ? () => onPresentationFinished(presentingRound.id)
              : undefined
          }
        />
      )}

      {dialog === 'add' && <AddPersonDialog view={view} onClose={() => setDialog(null)} onAdded={() => refresh()} />}
      {dialog === 'cohosts' && <CoHostsDialog view={view} onClose={() => setDialog(null)} onSaved={() => refresh()} />}
      {dialog === 'round' && (
        <OpenRoundDialog
          view={view}
          number={nextNumber}
          onClose={() => setDialog(null)}
          onOpened={(title) => {
            setDialog(null);
            toast.success(`Đã mở ${title} — học viên bầu được rồi`);
            refresh();
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && (
        <PersonDialog
          view={view}
          attendee={dialog.person}
          onClose={() => setDialog(null)}
          onChangeTeam={(team) => {
            const a = dialog.person;
            setDialog(null);
            act(() => updateAttendeeTeam(id, a.id, team), `Đã xác nhận ${a.fullName}: ${team}`);
          }}
          onRemove={() => {
            const a = dialog.person;
            setDialog(null);
            setPending({ kind: 'remove', attendee: a });
          }}
        />
      )}

      <ConfirmDialog
        // Giữ hộp thoại (nút bị khoá) trong lúc đang chạy: double-click không rơi xuống danh sách bên dưới.
        open={pending !== null}
        busy={busy}
        danger={pending?.kind === 'remove' || (pending?.kind === 'end' && view.status === 'CHECKIN')}
        title={confirmTitle(pending, view)}
        description={confirmDescription(pending, view, openRound)}
        confirmLabel={confirmLabel(pending, view)}
        onConfirm={confirmPending}
        onCancel={cancelPending}
      />
    </Shell>
  );
}

function confirmTitle(p: Pending, view: VoteHostView): string {
  if (!p) return '';
  if (p.kind === 'endRound') return 'Kết thúc vòng này?';
  if (p.kind === 'end') return view.status === 'CHECKIN' ? 'Đóng lớp mà không bầu?' : 'Kết thúc lớp?';
  if (p.kind === 'publish') return roundHasPrizes(p.round) ? `Công bố ${p.round.title}, không trình chiếu?` : `Công bố ${p.round.title}?`;
  return 'Xoá khỏi danh sách?';
}

function confirmDescription(p: Pending, view: VoteHostView, openRound: HostRound | null): string {
  if (!p) return '';
  if (p.kind === 'endRound') {
    return `${openRound ? `${openRound.title}: đã bầu ${openRound.voted}/${view.progress.attended}. ` : ''}Khoá phiếu vòng này, ra kết quả vòng. Lớp vẫn mở — bạn mở vòng tiếp theo khi sẵn sàng.`;
  }
  if (p.kind === 'end') {
    if (view.status === 'CHECKIN') {
      return `Lớp chưa bắt đầu bầu (${view.progress.attended} người đã điểm danh). Đóng bây giờ thì lớp kết thúc hẳn, không có bầu chọn và không có kết quả — dùng khi mở nhầm hoặc buổi bị huỷ.`;
    }
    return `${openRound ? `${openRound.title} đang mở sẽ kết thúc luôn (đã bầu ${openRound.voted}/${view.progress.attended}). ` : ''}Kết thúc lớp là đóng hẳn buổi — không mở thêm vòng nào nữa. Học viên chỉ thấy kết quả từng vòng sau khi bạn trình chiếu / công bố.`;
  }
  if (p.kind === 'publish') {
    return roundHasPrizes(p.round)
      ? 'Điện thoại học viên sẽ hiện ngay thứ hạng và giải của vòng này.'
      : 'Không team nào nhận phiếu ở vòng này nên không có giải và không có màn trình chiếu. Điện thoại học viên sẽ hiện kết quả này ngay.';
  }
  return `${p.attendee.fullName} sẽ bị xoá khỏi lớp (vd không có mặt mà vẫn quét được QR).`;
}

function confirmLabel(p: Pending, view: VoteHostView): string {
  if (!p) return '';
  if (p.kind === 'endRound') return 'Kết thúc vòng';
  if (p.kind === 'end') return view.status === 'CHECKIN' ? 'Đóng lớp' : 'Kết thúc lớp';
  if (p.kind === 'publish') return 'Công bố';
  return 'Xoá';
}

/** Một vòng đã kết thúc: trình chiếu / công bố kết quả vòng, xem chi tiết số phiếu. */
function RoundCard({
  round,
  attended,
  manage,
  lateAdds,
  onPresent,
  onPublish,
}: {
  round: HostRound;
  attended: number;
  manage: boolean;
  lateAdds: VoteHostView['lateAdds'];
  onPresent: () => void;
  onPublish: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const hasPrizes = roundHasPrizes(round);
  const winners = (round.results ?? []).filter((r) => r.rank === 1 && r.prize).map((r) => r.team);
  return (
    <section className={cardClass}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[18px] font-semibold text-[#111827] [overflow-wrap:anywhere] dark:text-white">{round.title}</h3>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[12px] font-medium',
                round.publishedAt
                  ? 'bg-[#22C55E]/10 text-[#15803D] dark:text-[#4ADE80]'
                  : 'bg-[#FFF8E7] text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]',
              )}
            >
              {round.publishedAt ? 'Học viên đã thấy kết quả' : 'Chờ công bố'}
            </span>
          </div>
          <p className="mt-1 text-[14px] text-[#6B7280] dark:text-gray-400">
            {round.voted}/{attended} người đã bầu · {round.candidateTeams.length} team trên phiếu
            {/* results null = người chỉ xem (MANAGER lớp người khác) chưa được thấy kết quả vòng này. */}
            {!round.results && ' · kết quả hiện cho bạn sau khi người tổ chức công bố'}
            {round.results && !hasPrizes && ' · không team nào nhận phiếu nên không có giải'}
            {round.publishedAt && winners.length > 0 && ` · ${round.results?.find((r) => r.rank === 1)?.prize}: ${winners.join(', ')}`}
          </p>
        </div>
        {hasPrizes && (
          <div className="flex flex-col items-start gap-1">
            <ActionButton onClick={onPresent}>
              <Presentation className="h-4 w-4" /> Trình chiếu kết quả
            </ActionButton>
            {/* Trình chiếu chỉ chạy trên chính thiết bị bấm nút — nói rõ để không bấm trên điện thoại. */}
            <span className="text-[12px] text-[#9CA3AF]">Hiện trên màn hình này — bấm trên máy nối máy chiếu</span>
          </div>
        )}
        {manage && !round.publishedAt && round.results && (
          // Không team nào có giải (vd toàn phiếu trắng) thì không có gì để trình chiếu — công bố là nút chính.
          <ActionButton variant={hasPrizes ? 'secondary' : 'primary'} onClick={onPublish}>
            {hasPrizes ? 'Công bố ngay' : 'Công bố kết quả'}
          </ActionButton>
        )}
      </div>
      {round.results && (
        <div className="mt-4 border-t border-[#F1F3F6] pt-3 dark:border-white/[0.06]">
          <button type="button" onClick={() => setShowDetails((s) => !s)} className="flex w-full items-center justify-between text-left">
            <span className="text-[14px] font-medium text-[#374151] dark:text-gray-300">Chi tiết số phiếu</span>
            <span className="flex items-center gap-1.5 text-[14px] font-medium text-[#8A6410] dark:text-[#F4B63D]">
              {showDetails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showDetails ? 'Ẩn' : 'Hiện'}
            </span>
          </button>
          {showDetails ? (
            <div className="mt-3">
              <ResultsTable rows={round.results} showVotes />
              <LateAddsNote items={lateAdds} />
            </div>
          ) : (
            <p className="mt-1 text-[13px] text-[#9CA3AF]">Đang ẩn để không lộ kết quả nếu màn hình đang chiếu.</p>
          )}
        </div>
      )}
    </section>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-[#0B0E14]">
      <div className="mx-auto max-w-[1400px] space-y-5 px-2 py-4 sm:px-6">{children}</div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/tools/class-vote" className="inline-flex items-center gap-1 text-[14px] text-[#6B7280] hover:text-[#111827] dark:hover:text-white">
      <ArrowLeft className="h-4 w-4" /> Danh sách lớp
    </Link>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[14px] hover:bg-[#F9FAFB] dark:hover:bg-white/[0.04]',
        danger ? 'border-t border-[#F1F3F6] text-[#DC2626] dark:border-white/[0.06]' : 'text-[#111827] dark:text-gray-200',
      )}
    >
      <span className={danger ? 'text-[#DC2626]' : 'text-[#6B7280]'}>{icon}</span>
      {label}
    </button>
  );
}

/** Người trong lớp gom theo team; bấm vào tên để xác nhận/đổi team hoặc xoá. */
function TeamGroups({ attendees, onPick }: { attendees: VoteAttendee[]; onPick: (a: VoteAttendee) => void }) {
  const groups = useMemo(() => {
    const m = new Map<string, VoteAttendee[]>();
    for (const a of attendees) {
      const k = a.teamName ?? '(chưa có team)';
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b, 'vi'));
  }, [attendees]);

  if (attendees.length === 0) {
    return <p className="py-10 text-center text-[15px] text-[#9CA3AF]">Chưa ai điểm danh.</p>;
  }
  return (
    <div className="space-y-4">
      {groups.map(([team, members]) => (
        <div key={team}>
          <div className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
            {team} · {members.length}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {members.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onPick(a)}
                className="rounded-full border border-[#E8EBEF] bg-white px-3 py-1.5 text-[14px] text-[#111827] transition-colors hover:border-[#F4B63D] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-gray-100"
              >
                {a.fullName}
                {a.addedLate && <span className="ml-1.5 text-[12px] text-[#8A6410] dark:text-[#F4B63D]">· muộn</span>}
                {a.addedByHost && !a.addedLate && <span className="ml-1.5 text-[12px] text-[#9CA3AF]">· thêm tay</span>}
                {a.voted && <span className="ml-1.5 text-[12px] text-[#9CA3AF]">✓</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
