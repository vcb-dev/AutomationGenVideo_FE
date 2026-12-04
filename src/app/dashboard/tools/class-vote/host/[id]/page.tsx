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
  closeCheckin,
  endClass,
  fetchHostView,
  publishResults,
  removeAttendee,
  rotateQr,
  updateAttendeeTeam,
  voteApiError,
} from '@/lib/vote-class/api';
import { usePoll } from '@/lib/vote-class/use-poll';
import type { VoteAttendee, VoteHostView } from '@/types/vote-class';
import { formatDateTime, joinOrigin, LateAddsNote, ResultsTable, StatusBadge } from '@/components/vote-class/shared';
import { ResultsPresentation } from '@/components/vote-class/ResultsPresentation';
import { ProjectionStage } from '@/components/vote-class/ProjectionStage';
import { AddPersonDialog, CoHostsDialog, PersonDialog } from '@/components/vote-class/HostDialogs';
import { ActionButton } from '@/components/lucky-spin/ActionButton';
import { ConfirmDialog } from '@/components/lucky-spin/ConfirmDialog';
import { cardClass, cardTitleClass, counterLabelClass } from '@/components/lucky-spin/styles';

const QR_OPTIONS = { width: 720, margin: 1, color: { dark: '#0B0E14', light: '#ffffff' }, errorCorrectionLevel: 'M' as const };

type Pending = 'close' | 'end' | 'publish' | { remove: VoteAttendee } | null;
type DialogState = 'add' | 'cohosts' | { person: VoteAttendee } | null;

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
  const [presenting, setPresenting] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Lớp đã khoá phiếu và đã công bố: không còn gì thay đổi, thôi hỏi lại.
  useEffect(() => {
    setStopPoll(!!view && view.status === 'ENDED' && !!view.publishedAt);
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
    if (pending === 'close') await act(() => closeCheckin(id), 'Đã khoá điểm danh — mọi người bầu được rồi');
    else if (pending === 'end') {
      const msg = view?.status === 'CHECKIN' ? 'Đã đóng lớp (không bầu)' : 'Đã kết thúc lớp';
      if (await act(() => endClass(id), msg)) setShowDetails(false);
    } else if (pending === 'publish') await act(() => publishResults(id), 'Đã công bố cho học viên');
    else if (pending && 'remove' in pending) {
      await act(() => removeAttendee(id, pending.remove.id), `Đã xoá ${pending.remove.fullName} khỏi danh sách`);
    }
  };

  const onPresentationFinished = useCallback(() => {
    publishResults(id)
      .then(() => refresh())
      .catch((err) => toast.error(voteApiError(err, 'Chưa công bố được cho học viên')));
  }, [id, refresh]);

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
  const hasPrizes = !!view.results?.some((r) => r.prize);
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
            label: 'Bắt đầu bầu chọn',
            hint: startBlocker ?? 'Danh sách sẽ khoá — người đến sau phải được thêm tay',
            blocked: !!startBlocker,
            onClick: () => setPending('close'),
          }
        : view.status === 'VOTING'
          ? {
              label: 'Kết thúc lớp',
              hint: 'Dừng bầu, ra kết quả. Học viên chỉ thấy kết quả khi bạn trình chiếu / công bố',
              blocked: false,
              onClick: () => setPending('end'),
            }
          : null;

  return (
    <Shell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <BackLink />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 text-[26px] font-bold tracking-[-0.02em] text-[#111827] [overflow-wrap:anywhere] sm:text-[30px] dark:text-white">
              {view.title}
            </h1>
            <StatusBadge status={view.status} />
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
                        setPending('end');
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
                <p className="mt-1 text-[13px] text-[#9CA3AF]">Bấm “Chiếu” để phóng to mã lên máy chiếu. Đừng quét bằng tài khoản đang điều khiển lớp.</p>
              </>
            ) : (
              <p className="py-16 text-[15px] text-[#9CA3AF]">Mã QR chỉ hiện với người tổ chức lớp.</p>
            )}
          </section>

          <section className={cn(cardClass, 'order-1 lg:order-2')}>
            <div className="mb-4 flex flex-wrap items-baseline gap-2.5">
              <span className="text-[44px] font-bold leading-none tracking-[-0.02em] text-[#F4B63D]">{view.progress.attended}</span>
              <span className={counterLabelClass}>đã điểm danh · {new Set(view.attendees.map((a) => a.teamName ?? '')).size} team</span>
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
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center gap-2 rounded-[12px] bg-white px-3 py-2 dark:bg-white/[0.04]"
                    >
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
          <section className={cardClass}>
            <h2 className={cardTitleClass}>Tiến độ bầu</h2>
            <div className="mt-4 text-[64px] font-bold leading-none tracking-[-0.03em]">
              <span className="text-[#F4B63D]">{view.progress.voted}</span>
              <span className="text-[32px] text-[#9CA3AF]"> / {view.progress.attended}</span>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-[#F4B63D] transition-all duration-700"
                style={{ width: `${view.progress.attended ? (view.progress.voted / view.progress.attended) * 100 : 0}%` }}
              />
            </div>
            <p className="mt-3 text-[14px] text-[#6B7280] dark:text-gray-400">
              Chỉ hiện tổng số — không ai thấy ai đã/chưa bầu. Số phiếu từng team giữ kín tới khi kết thúc lớp.
            </p>
            <div className="mt-5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
              Team trên phiếu ({view.candidateTeams.length})
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {view.candidateTeams.map((t) => (
                <span key={t} className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[13px] font-medium text-[#374151] dark:bg-white/[0.06] dark:text-gray-300">
                  {t}
                </span>
              ))}
            </div>
          </section>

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
        <div className="space-y-5">
          <section className={cn(cardClass, 'flex flex-wrap items-center gap-5')}>
            <div className="min-w-0 flex-1">
              <h2 className={cardTitleClass}>Đã kết thúc lớp</h2>
              <p className="mt-1 text-[15px] text-[#6B7280] dark:text-gray-400">
                {view.candidateTeams.length === 0 ? (
                  'Lớp đã đóng trước khi bắt đầu bầu — không có kết quả.'
                ) : (
                  <>
                    {view.progress.voted}/{view.progress.attended} người đã bầu ·{' '}
                    {/* results null = người chỉ xem (MANAGER lớp người khác) chưa được thấy kết quả — không kết luận gì. */}
                    {view.results && !hasPrizes && 'không team nào nhận phiếu nên không có giải · '}
                    {!view.results && 'kết quả hiện cho bạn sau khi người tổ chức công bố · '}
                    {view.publishedAt ? (
                      <b className="font-semibold text-[#111827] dark:text-white">Học viên đã thấy kết quả</b>
                    ) : (
                      'Điện thoại học viên đang chờ công bố'
                    )}
                  </>
                )}
              </p>
            </div>
            {hasPrizes && (
              <div className="flex flex-col items-start gap-1">
                <ActionButton onClick={() => setPresenting(true)}>
                  <Presentation className="h-4 w-4" /> Trình chiếu kết quả
                </ActionButton>
                {/* Trình chiếu chỉ chạy trên chính thiết bị bấm nút — nói rõ để không bấm trên điện thoại. */}
                <span className="text-[12px] text-[#9CA3AF]">Hiện trên màn hình này — bấm trên máy nối máy chiếu</span>
              </div>
            )}
            {manage && !view.publishedAt && (
              // Không team nào có giải (vd toàn phiếu trắng) thì không có gì để trình chiếu — công bố là nút chính.
              <ActionButton variant={hasPrizes ? 'secondary' : 'primary'} onClick={() => setPending('publish')}>
                {hasPrizes ? 'Công bố ngay' : 'Công bố kết quả'}
              </ActionButton>
            )}
          </section>

          {view.candidateTeams.length > 0 && view.results && (
          <section className={cardClass}>
            <button
              type="button"
              onClick={() => setShowDetails((s) => !s)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className={cardTitleClass}>Chi tiết số phiếu</span>
              <span className="flex items-center gap-1.5 text-[14px] font-medium text-[#8A6410] dark:text-[#F4B63D]">
                {showDetails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showDetails ? 'Ẩn' : 'Hiện'}
              </span>
            </button>
            {!showDetails ? (
              <p className="mt-2 text-[14px] text-[#9CA3AF]">Đang ẩn để không lộ kết quả nếu màn hình đang chiếu.</p>
            ) : (
              <div className="mt-4">
                <ResultsTable rows={view.results ?? []} showVotes />
                <LateAddsNote items={view.lateAdds} />
              </div>
            )}
          </section>
          )}
        </div>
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
          {/* Đóng lớp khi chưa bầu (mở nhầm / buổi huỷ): để ngay cạnh, khỏi phải đoán mở menu ⋯. */}
          {view.status === 'CHECKIN' && (
            <ActionButton
              variant="secondary"
              disabled={busy}
              onClick={() => setPending('end')}
              className="w-full !text-[#DC2626] sm:w-auto"
            >
              Đóng lớp (không bầu)
            </ActionButton>
          )}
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
            view.status === 'ENDED' && hasPrizes
              ? () => {
                  setProjecting(false);
                  setPresenting(true);
                }
              : undefined
          }
          onClose={() => setProjecting(false)}
        />
      )}

      {presenting && view.results && (
        <ResultsPresentation
          title={view.title}
          rows={view.results}
          prizeNames={view.prizeNames}
          onClose={() => setPresenting(false)}
          // Chỉ tự công bố khi trình chiếu trên màn lớn (máy chiếu). Bấm trên điện thoại thì máy chiếu không
          // hiện gì — tự công bố lúc đó là lộ kết quả cho học viên trước khi cả lớp được xem.
          onFinished={manage && !view.publishedAt && window.innerWidth >= 1024 ? onPresentationFinished : undefined}
        />
      )}

      {dialog === 'add' && <AddPersonDialog view={view} onClose={() => setDialog(null)} onAdded={() => refresh()} />}
      {dialog === 'cohosts' && <CoHostsDialog view={view} onClose={() => setDialog(null)} onSaved={() => refresh()} />}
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
            setPending({ remove: a });
          }}
        />
      )}

      <ConfirmDialog
        // Giữ hộp thoại (nút bị khoá) trong lúc đang chạy: double-click không rơi xuống danh sách bên dưới.
        open={pending !== null}
        busy={busy}
        danger={(!!pending && typeof pending === 'object') || (pending === 'end' && view.status === 'CHECKIN')}
        title={
          pending === 'close'
            ? 'Bắt đầu bầu chọn?'
            : pending === 'end'
              ? view.status === 'CHECKIN'
                ? 'Đóng lớp mà không bầu?'
                : 'Kết thúc lớp?'
              : pending === 'publish'
                ? hasPrizes
                  ? 'Công bố ngay, không trình chiếu?'
                  : 'Công bố kết quả?'
                : 'Xoá khỏi danh sách?'
        }
        description={
          pending === 'close'
            ? `Khoá danh sách ${view.progress.attended} người — không ai tự quét QR vào được nữa. Các team có mặt lên phiếu bầu.`
            : pending === 'end'
              ? view.status === 'CHECKIN'
                ? `Lớp chưa bắt đầu bầu (${view.progress.attended} người đã điểm danh). Đóng bây giờ thì lớp kết thúc hẳn, không có bầu chọn và không có kết quả — dùng khi mở nhầm hoặc buổi bị huỷ.`
                : `Đã bầu ${view.progress.voted}/${view.progress.attended}. Kết thúc là khoá phiếu, không ai bầu được nữa. Học viên chỉ thấy kết quả sau khi bạn trình chiếu / công bố.`
              : pending === 'publish'
                ? hasPrizes
                  ? 'Điện thoại học viên sẽ hiện ngay thứ hạng và giải.'
                  : 'Không team nào nhận phiếu nên không có giải và không có màn trình chiếu. Điện thoại học viên sẽ hiện kết quả này ngay.'
                : pending && typeof pending === 'object'
                  ? `${pending.remove.fullName} sẽ bị xoá khỏi lớp (vd không có mặt mà vẫn quét được QR).`
                  : ''
        }
        confirmLabel={
          pending === 'close'
            ? 'Bắt đầu bầu'
            : pending === 'end'
              ? view.status === 'CHECKIN'
                ? 'Đóng lớp'
                : 'Kết thúc lớp'
              : pending === 'publish'
                ? 'Công bố'
                : 'Xoá'
        }
        onConfirm={confirmPending}
        onCancel={cancelPending}
      />
    </Shell>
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
