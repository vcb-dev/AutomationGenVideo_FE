'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Trophy,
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
  resolveAward,
  rotateQr,
  updateAttendeeTeam,
  voteApiError,
} from '@/lib/vote-class/api';
import { usePoll } from '@/lib/vote-class/use-poll';
import type { ResolveAwardAction, VoteAttendee, VoteHostAward, VoteHostView } from '@/types/vote-class';
import { AwardsSummaryStage } from '@/components/vote-class/AwardsSummaryStage';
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
  | { kind: 'endRound'; roundId: string | null }
  | { kind: 'end' }
  | { kind: 'publish'; round: HostRound }
  | { kind: 'publishAward'; award: VoteHostAward }
  /** Xử lý giải hoà / không có phiếu — không hoàn tác được nên luôn hỏi lại. */
  | { kind: 'resolve'; award: VoteHostAward; action: ResolveAwardAction }
  | { kind: 'remove'; attendee: VoteAttendee }
  | null;
type DialogState = 'add' | 'cohosts' | 'round' | { person: VoteAttendee } | null;

const roundHasPrizes = (r: HostRound | null | undefined) => !!r?.results?.some((x) => x.prize);
/** Tên giải dài không kéo dãn nút. */
const shortTitle = (t: string, max = 28) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);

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
  /** Trao giải: chiếu bảng tổng kết toàn màn hình. */
  const [showSummary, setShowSummary] = useState(false);
  /**
   * Trình chiếu / tổng kết mở từ màn "Chiếu": đóng xong quay về màn Chiếu — không rơi về trang điều khiển
   * (trang này có thể đang hiện người đang hoà kèm số phiếu, mà máy chiếu thì cả phòng đang nhìn).
   */
  const [resumeProjection, setResumeProjection] = useState(false);
  /** Đã chiếu tổng kết ít nhất một lần → "Kết thúc lớp" thành nút chính. */
  const [summaryShown, setSummaryShown] = useState(false);
  /** Trao giải: giải được chọn để mở bầu (null = giải chưa mở đầu tiên). */
  const [awardToOpen, setAwardToOpen] = useState<string | null>(null);

  // Lớp đã kết thúc và mọi vòng đã công bố: không còn gì thay đổi, thôi hỏi lại.
  useEffect(() => {
    setStopPoll(
      !!view &&
        view.status === 'ENDED' &&
        (view.mode === 'AWARDS'
          ? view.awards.every((a) => a.publishedAt || a.status === 'PENDING')
          : view.rounds.every((r) => r.publishedAt)),
    );
  }, [view]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const cancelPending = useCallback(() => setPending(null), []);

  // Người tổ chức khác (máy khác) vừa mở / kết thúc vòng trong lúc mình đang mở hộp thoại: đóng hộp cũ, báo nhẹ —
  // không để hộp "Mở vòng 3" tự đổi thành "Mở vòng 4" hay hộp "Kết thúc vòng" cho một vòng đã kết thúc.
  const liveOpenRoundId = view?.openRoundId ?? null;
  const prevOpenRoundId = useRef(liveOpenRoundId);
  useEffect(() => {
    if (prevOpenRoundId.current === liveOpenRoundId) return;
    prevOpenRoundId.current = liveOpenRoundId;
    if (busy) return; // chính mình vừa bấm
    if (dialog === 'round' && liveOpenRoundId) {
      setDialog(null);
      setAwardToOpen(null);
      toast('Người tổ chức khác vừa mở bầu — màn hình đã cập nhật');
    }
    if (pending?.kind === 'endRound' && pending.roundId !== liveOpenRoundId) {
      setPending(null);
      toast('Người tổ chức khác vừa chốt phiếu — màn hình đã cập nhật');
    }
  }, [liveOpenRoundId, busy, dialog, pending]);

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
    if (pending.kind === 'endRound') {
      await act(
        () => endRound(id, pending.roundId ?? undefined),
        view?.mode === 'AWARDS' ? 'Đã chốt phiếu' : 'Đã kết thúc vòng — xem kết quả bên dưới',
      );
    } else if (pending.kind === 'resolve') {
      const { award: a, action } = pending;
      await act(
        () => resolveAward(id, a.id, action),
        action === 'REVOTE' ? `Đã mở bầu lại giải “${a.title}”` : action === 'CO_WINNERS' ? `Đã trao đồng giải “${a.title}”` : `Không trao giải “${a.title}”`,
      );
    } else if (pending.kind === 'end') {
      await act(() => endClass(id), view?.status === 'CHECKIN' ? 'Đã đóng lớp (không bầu)' : 'Đã kết thúc lớp');
    } else if (pending.kind === 'publish') {
      const r = pending.round;
      await act(() => publishRound(id, r.id), `Đã công bố kết quả ${r.title} cho học viên`);
    } else if (pending.kind === 'publishAward') {
      const a = pending.award;
      await act(() => publishRound(id, a.id), `Đã công bố giải “${a.title}” cho học viên`);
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
  // Giải đầu tiên là giải cá nhân: chỉ cần 2 người có mặt (không cần 2 team).
  const firstIsPerson = view.mode === 'AWARDS' && view.awards.find((a) => a.status === 'PENDING')?.target === 'PERSON';
  // Chặn sẵn ở nút (kèm lý do) thay vì để bấm rồi mới báo lỗi.
  const startBlocker =
    unconfirmed.length > 0
      ? `Còn ${unconfirmed.length} người chờ xác nhận team`
      : firstIsPerson
        ? view.progress.attended < 2
          ? 'Cần ít nhất 2 người có mặt'
          : null
        : teamCount < 2
          ? 'Cần người của ít nhất 2 team có mặt'
          : null;
  // ── Trao giải theo hạng mục: mỗi giải một lượt bầu, chỉ trao đội thắng ──
  const awardsMode = view.mode === 'AWARDS';
  const awards = view.awards;
  const decisionAward = awards.find((a) => a.status === 'TIE' || a.status === 'NO_VOTES') ?? null;
  const nextAward = awards.find((a) => a.status === 'PENDING') ?? null;
  const awardsGiven = awards.filter((a) => a.status === 'AWARDED');
  // WAITING (người chỉ xem: giải đã chốt mà chưa công bố) cũng là chưa xong — không ghi "Đã xong các giải".
  const awardsLeft = awards.filter(
    (a) => a.status === 'PENDING' || a.status === 'OPEN' || a.status === 'TIE' || a.status === 'NO_VOTES' || a.status === 'WAITING',
  );
  const allAwardsDone = awardsMode && awards.length > 0 && awardsLeft.length === 0;
  /** Người chỉ xem: có giải đã chốt mà chưa công bố (có thể đang hoà) — không ghi "Tiếp theo: …" như thể đã xong. */
  const viewerWaiting = awards.some((a) => a.status === 'WAITING');
  /** Lớp trao giải đã kết thúc và có giải đã công bố: màn Chiếu có nút "Chiếu tổng kết". */
  const endedSummary = awardsMode && view.status === 'ENDED' && awards.some((a) => a.status === 'AWARDED' && !!a.publishedAt);
  // Ghi nhớ ĐÚNG giải lúc bấm — không để hộp tự đổi sang giải khác khi màn hình hỏi lại BE.
  const openAwardDialog = (awardId: string | null) => {
    setAwardToOpen(awardId);
    setDialog('round');
  };
  const resolveDecision = (a: VoteHostAward, action: ResolveAwardAction) => setPending({ kind: 'resolve', award: a, action });
  // `projecting` đọc lúc bấm: bấm từ màn Chiếu (onPrimary tắt màn Chiếu rồi mới gọi hàm này) thì còn là true.
  const presentAward = (awardId: string) => {
    if (projecting) setResumeProjection(true);
    setPresentingId(awardId);
  };
  const openSummary = () => {
    if (projecting) setResumeProjection(true);
    setShowSummary(true);
  };
  const closeStage = () => {
    setPresentingId(null);
    setShowSummary(false);
    if (resumeProjection) {
      setResumeProjection(false);
      setProjecting(true);
    }
  };
  // Giải đã trao mà chưa công bố gần nhất — bước tiếp theo tự nhiên là trình chiếu đội thắng.
  const toReveal = [...awardsGiven].reverse().find((a) => !a.publishedAt) ?? null;
  // Thanh dưới: MỘT nút chính theo đúng bước tiếp theo (+ tối đa một nút phụ).
  type BarAction = { label: string; onClick: () => void; danger?: boolean };
  const awardPrimary: (BarAction & { hint: string; blocked: boolean; secondary?: BarAction }) | null =
    !manage || !awardsMode || view.status === 'ENDED'
      ? null
      : view.status === 'CHECKIN'
        ? {
            label: `Bắt đầu: ${shortTitle(nextAward?.title ?? 'giải đầu tiên')}`,
            hint: startBlocker ?? 'Danh sách sẽ khoá — người đến sau phải được thêm tay',
            blocked: !!startBlocker || !nextAward,
            onClick: () => openAwardDialog(nextAward?.id ?? null),
            secondary: { label: 'Đóng lớp (không bầu)', onClick: () => setPending({ kind: 'end' }), danger: true },
          }
        : openRound
          ? {
              label: 'Chốt phiếu',
              hint: `${shortTitle(openRound.title)} · đã bầu ${openRound.voted}/${openRound.attended}. ${openRound.target === 'PERSON' ? 'Người' : 'Đội'} thắng rõ thì trao luôn; hoà thì bạn chọn`,
              blocked: false,
              onClick: () => setPending({ kind: 'endRound', roundId: openRound?.id ?? null }),
            }
          : decisionAward
            ? {
                // Hoà / không có phiếu: xử lý ngay ở thanh dưới, không phải tìm thẻ giải.
                label: decisionAward.status === 'TIE' ? `Bầu lại giữa ${decisionAward.target === 'PERSON' ? 'những người' : 'các đội'} đang hoà` : 'Bầu lại',
                hint: `${shortTitle(decisionAward.title)}: ${
                  decisionAward.status === 'TIE' ? `hoà phiếu ${decisionAward.tieTeams.join(' · ')}` : decisionAward.target === 'PERSON' ? 'không ai nhận phiếu' : 'không đội nào nhận phiếu'
                } — màn chiếu chưa hiện gì`,
                blocked: busy,
                onClick: () => resolveDecision(decisionAward, 'REVOTE'),
                secondary:
                  decisionAward.status === 'TIE'
                    ? { label: 'Trao đồng giải', onClick: () => resolveDecision(decisionAward, 'CO_WINNERS') }
                    : { label: 'Không trao giải này', onClick: () => resolveDecision(decisionAward, 'SKIP') },
              }
            : toReveal && nextAward
              ? {
                  label: `Trình chiếu ${toReveal.target === 'PERSON' ? 'người' : 'đội'} thắng: ${shortTitle(toReveal.title)}`,
                  hint: 'Chiếu trên máy nối máy chiếu — chiếu xong học viên thấy kết quả. Hoặc mở giải tiếp, công bố sau',
                  blocked: false,
                  onClick: () => presentAward(toReveal.id),
                  secondary: { label: `Mở bầu: ${shortTitle(nextAward.title)}`, onClick: () => openAwardDialog(nextAward.id) },
                }
              : nextAward
                ? {
                    label: `Mở bầu: ${shortTitle(nextAward.title)}`,
                    // Giải đội cần ít nhất 2 team có mặt — nói trước, kèm cách gỡ (thêm người muộn / kết thúc lớp).
                    hint:
                      nextAward.target !== 'PERSON' && view.presentTeams.length < 2
                        ? `Giải đội cần người của ít nhất 2 team có mặt (hiện còn ${view.presentTeams.length}) — thêm người đến muộn của team khác, hoặc kết thúc lớp`
                        : `Đã trao ${awardsGiven.length}/${awards.length} giải — học viên tự thấy phiếu, không phải quét lại QR`,
                    blocked: nextAward.target !== 'PERSON' && view.presentTeams.length < 2,
                    onClick: () => openAwardDialog(nextAward.id),
                  }
                : toReveal
                  ? {
                      // Hết giải nhưng còn giải đã trao mà chưa công bố: trình chiếu / công bố nó TRƯỚC — bảng tổng kết
                      // chiếu lên cả phòng không được lộ người thắng của giải chưa công bố.
                      label: `Trình chiếu ${toReveal.target === 'PERSON' ? 'người' : 'đội'} thắng: ${shortTitle(toReveal.title)}`,
                      hint: 'Công bố xong mọi giải mới chiếu tổng kết — chiếu trên máy nối máy chiếu, xong học viên thấy kết quả',
                      blocked: false,
                      onClick: () => presentAward(toReveal.id),
                      secondary: { label: 'Công bố ngay (không chiếu)', onClick: () => setPending({ kind: 'publishAward', award: toReveal }) },
                    }
                : !summaryShown
                  ? {
                      label: 'Chiếu tổng kết',
                      hint: 'Đã trao hết các giải — chiếu bảng tổng kết cho cả phòng, rồi kết thúc lớp',
                      blocked: false,
                      onClick: () => {
                        setSummaryShown(true);
                        openSummary();
                      },
                      secondary: { label: 'Kết thúc lớp', onClick: () => setPending({ kind: 'end' }) },
                    }
                  : {
                      label: 'Kết thúc lớp',
                      hint: 'Kết thúc lớp sẽ công bố bảng tổng kết lên điện thoại học viên',
                      blocked: false,
                      onClick: () => setPending({ kind: 'end' }),
                      secondary: { label: 'Chiếu lại tổng kết', onClick: openSummary },
                    };

  const rankedPrimary =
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
                onClick: () => setPending({ kind: 'endRound', roundId: openRound?.id ?? null }),
              }
            : {
                label: `Mở vòng ${nextNumber}`,
                hint: 'Học viên tự thấy phiếu mới, không phải quét lại QR',
                blocked: false,
                onClick: () => setDialog('round'),
              }
          : null;
  const primary = awardsMode ? awardPrimary : rankedPrimary;

  const openPresentation = (r: HostRound) => setPresentingId(r.id);
  const presentingAward = awards.find((a) => a.id === presentingId) ?? null;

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
                {awardsMode ? (decisionAward ? (decisionAward.status === 'TIE' ? 'Cần xử lý hoà' : 'Giải chưa có phiếu') : allAwardsDone ? 'Đã xong các giải' : 'Giữa các giải') : 'Nghỉ giữa các vòng'}
              </span>
            ) : (
              // Đang có vòng mở thì nhãn "<vòng> đang bầu" bên cạnh đã đủ — không hiện thêm "Đang bầu".
              !openRound && <StatusBadge status={view.status} />
            )}
            {openRound && (
              <span className="rounded-full bg-[#FFF8E7] px-3 py-1 text-[13px] font-semibold text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]">
                {openRound.title} đang bầu
              </span>
            )}
          </div>
          <p className="mt-1 text-[14px] text-[#6B7280] dark:text-gray-400">
            {view.ownerName}
            {view.coHosts.length > 0 && ` · cùng ${view.coHosts.map((c) => c.fullName).join(', ')}`} · {(awardsMode ? awards.map((a) => a.title) : view.prizeNames).join(' · ')}
          </p>
        </div>

        {/* ml-auto: khi xuống dòng trên điện thoại vẫn bám mép phải → menu ⋯ (neo right-0) không tràn mép trái. */}
        <div className="ml-auto flex items-center gap-2">
          {offline && (
            <span className="flex items-center gap-1.5 rounded-full bg-[#FFF8E7] px-3 py-1.5 text-[13px] text-[#8A6410]">
              <WifiOff className="h-3.5 w-3.5" /> Mất kết nối — đang thử lại
            </span>
          )}
          {/* Trao giải: lớp đã kết thúc vẫn vào màn Chiếu được (để chiếu tổng kết). */}
          {manage && (view.status !== 'ENDED' || awardsMode) && (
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
                  Điểm danh một lần cho cả buổi — {awardsMode ? 'các giải' : 'các vòng bầu'} sau không phải quét lại. Bấm “Chiếu” để phóng to mã lên máy chiếu.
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

      {awardsMode && allAwardsDone && view.status === 'VOTING' && (
        // Trao xong hết: tổng kết lên đầu trang (cả trên điện thoại) — bước còn lại chỉ là chiếu tổng kết và kết thúc lớp.
        <AwardsSummaryCard title={view.title} awards={awards} onProject={() => { setSummaryShown(true); setShowSummary(true); }} />
      )}

      {view.status === 'VOTING' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {openRound ? (
            <section className={cardClass}>
              <h2 className={cardTitleClass}>{openRound.title} · đang bầu</h2>
              <div className="mt-4 text-[64px] font-bold leading-none tracking-[-0.03em]">
                <span className="text-[#F4B63D]">{openRound.voted}</span>
                <span className="text-[32px] text-[#9CA3AF]"> / {openRound.attended}</span>
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-white/[0.06]">
                <div
                  className="h-full rounded-full bg-[#F4B63D] transition-all duration-700"
                  style={{ width: `${openRound.attended ? (openRound.voted / openRound.attended) * 100 : 0}%` }}
                />
              </div>
              <p className="mt-3 text-[14px] text-[#6B7280] dark:text-gray-400">
                Chỉ hiện tổng số — không ai thấy ai đã/chưa bầu. Số phiếu giữ kín tới khi {awardsMode ? 'chốt phiếu' : 'kết thúc vòng'}.
              </p>
              <div className="mt-5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
                {openRound.target === 'PERSON' ? 'Người' : 'Team'} trên phiếu {awardsMode ? 'giải' : 'vòng'} này ({openRound.candidateTeams.length})
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {openRound.candidateTeams.map((t) => (
                  <span key={t} className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[13px] font-medium text-[#374151] dark:bg-white/[0.06] dark:text-gray-300">
                    {t}
                  </span>
                ))}
              </div>
            </section>
          ) : awardsMode ? (
            allAwardsDone ? null : (
              <section className={cn(cardClass, decisionAward && 'border-[#EF4444]/40')}>
                <div className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">Bây giờ</div>
                <h2 className="mt-1 text-[22px] font-bold text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                  {decisionAward
                    ? `${decisionAward.status === 'TIE' ? 'Hoà phiếu' : 'Chưa có phiếu'}: ${decisionAward.title}`
                    : !manage && viewerWaiting
                      ? 'Chờ người tổ chức công bố / xử lý'
                      : nextAward
                        ? `Tiếp theo: ${nextAward.title}`
                        : 'Chờ xử lý'}
                </h2>
                {decisionAward ? (
                  <>
                    {(() => {
                      // Số phiếu của vòng vừa chốt — để người tổ chức quyết định (chỉ người tổ chức thấy).
                      const last = rounds.find((r) => r.id === decisionAward.roundIds[decisionAward.roundIds.length - 1]);
                      const top = (last?.results ?? []).filter((r) => (r.votes ?? 0) > 0).slice(0, 4);
                      return top.length ? (
                        <ul className="mt-3 space-y-1.5">
                          {top.map((r) => (
                            <li key={r.team} className="flex items-center justify-between rounded-[12px] bg-[#F9FAFB] px-3.5 py-2 text-[15px] dark:bg-white/[0.03]">
                              <span className={cn('[overflow-wrap:anywhere]', decisionAward.tieTeams.includes(r.team) && 'font-semibold text-[#111827] dark:text-white')}>
                                {r.team}
                              </span>
                              <span className="tabular-nums text-[#6B7280]">{r.votes} phiếu</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[15px] text-[#6B7280] dark:text-gray-400">{last && last.voted === 0
                            ? 'Chưa ai nộp phiếu giải này.'
                            : `Không ${decisionAward.target === 'PERSON' ? 'ai' : 'đội nào'} nhận phiếu (mọi người bỏ phiếu trắng).`}</p>
                      );
                    })()}
                    {manage && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <ActionButton disabled={busy} onClick={() => resolveDecision(decisionAward, 'REVOTE')}>
                          {decisionAward.status === 'TIE' ? `Bầu lại giữa ${decisionAward.tieTeams.length} ${decisionAward.target === 'PERSON' ? 'người' : 'đội'}` : 'Bầu lại'}
                        </ActionButton>
                        {decisionAward.status === 'TIE' ? (
                          <ActionButton variant="secondary" disabled={busy} onClick={() => resolveDecision(decisionAward, 'CO_WINNERS')}>
                            Trao đồng giải
                          </ActionButton>
                        ) : (
                          <ActionButton variant="secondary" disabled={busy} onClick={() => resolveDecision(decisionAward, 'SKIP')}>
                            Không trao giải này
                          </ActionButton>
                        )}
                      </div>
                    )}
                    <p className="mt-3 text-[13px] text-[#9CA3AF]">Màn chiếu chưa hiện gì — học viên chỉ thấy “chờ công bố”.</p>
                  </>
                ) : (
                  <p className="mt-2 text-[15px] leading-relaxed text-[#6B7280] dark:text-gray-400">
                    Đã trao {awardsGiven.length}/{awards.length} giải.{' '}
                    {toReveal
                      ? `“${toReveal.title}” chưa công bố — trình chiếu ${toReveal.target === 'PERSON' ? 'người' : 'đội'} thắng, hoặc mở giải tiếp rồi công bố sau.`
                      : manage
                        ? 'Học viên vẫn ở trong lớp và tự thấy phiếu khi bạn mở giải tiếp.'
                        : 'Học viên tự thấy phiếu khi người tổ chức mở giải tiếp.'}
                  </p>
                )}
              </section>
            )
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
            {rounds.filter((r) => r.openedAt).length === 0
              ? 'Lớp đã đóng trước khi bắt đầu bầu — không có kết quả.'
              : awardsMode
                ? `Đã trao ${awardsGiven.length}/${awards.length} giải · ${view.progress.attended} người trong lớp. Bảng tổng kết đã công bố cho học viên.${
                    decisionAward && manage
                      ? ` Còn “${decisionAward.title}” chưa xử lý — chọn ở thẻ giải bên dưới, học viên thấy ngay.`
                      : ''
                  }`
                : `${rounds.length} vòng bầu · ${view.progress.attended} người trong lớp. Kết quả từng vòng ở bên dưới.`}
          </p>
        </section>
      )}

      {awardsMode && view.status === 'ENDED' && awardsGiven.length > 0 && (
        <AwardsSummaryCard title={view.title} awards={awards} onProject={() => setShowSummary(true)} />
      )}

      {awardsMode && view.status !== 'CHECKIN' && (
        <section className="space-y-3">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#6B7280] dark:text-gray-400">
            {/* Người chỉ xem chỉ biết giải đã công bố — đếm theo đó, không ghi "đã trao" lệch với người tổ chức. */}
            Các giải ({awardsGiven.length}/{awards.length} {manage ? 'đã trao' : 'đã công bố'})
          </h2>
          {awards.map((a) => (
            <AwardCard
              key={a.id}
              award={a}
              rounds={rounds.filter((r) => a.roundIds.includes(r.id))}
              attended={view.progress.attended}
              manage={manage}
              classOpen={view.status === 'VOTING'}
              canOpen={manage && view.status === 'VOTING' && !openRound && !decisionAward}
              busy={busy}
              onOpen={() => {
                setAwardToOpen(a.id);
                setDialog('round');
              }}
              onResolve={(action) => resolveDecision(a, action)}
              onPresent={() => setPresentingId(a.id)}
              onPublish={() => setPending({ kind: 'publishAward', award: a })}
            />
          ))}
        </section>
      )}

      {!awardsMode && endedRounds.length > 0 && (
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
              primary.blocked || (awardsMode && decisionAward)
                ? 'block w-full text-[#8A6410] sm:w-auto dark:text-[#F4B63D]'
                : 'hidden text-[#6B7280] dark:text-gray-400',
            )}
          >
            {primary.hint}
          </span>
          {/* Trao giải: tối đa một nút phụ theo đúng bước (đồng giải / không trao / mở giải tiếp / kết thúc lớp…);
              kết thúc sớm nằm ở menu ⋯ (có hỏi lại "còn N giải chưa trao"). */}
          {awardsMode && awardPrimary?.secondary && (
            <ActionButton
              variant="secondary"
              disabled={busy}
              onClick={awardPrimary.secondary.onClick}
              className={cn('w-full sm:w-auto', awardPrimary.secondary.danger && '!text-[#DC2626]')}
            >
              {awardPrimary.secondary.label}
            </ActionButton>
          )}
          {/* Xếp hạng: đóng lớp khi chưa bầu / kết thúc cả buổi để ngay cạnh, khỏi phải đoán mở menu ⋯. */}
          {!awardsMode && (
            <ActionButton
              variant="secondary"
              disabled={busy}
              onClick={() => setPending({ kind: 'end' })}
              className="w-full !text-[#DC2626] sm:w-auto"
            >
              {view.status === 'CHECKIN' ? 'Đóng lớp (không bầu)' : 'Kết thúc lớp'}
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
          // Trao giải đang chờ xử lý hoà: nút trên màn chiếu ("Bầu lại giữa…") làm lộ có hoà — không hiện.
          primaryLabel={
            // Lớp trao giải đã kết thúc (thanh dưới không còn bước nào): máy chiếu vẫn chiếu được tổng kết.
            endedSummary
              ? 'Chiếu tổng kết'
              : primary && !primary.blocked && !(awardsMode && decisionAward)
                ? primary.label
                : null
          }
          onPrimary={() => {
            // Gọi trước khi tắt màn Chiếu: presentAward/openSummary còn đọc được projecting = true.
            if (endedSummary) openSummary();
            else primary?.onClick();
            setProjecting(false);
          }}
          onPresent={
            // Trao giải: nút chính đã là bước trình chiếu / tổng kết — không thêm nút "Trình chiếu kết quả" trùng.
            awardsMode
              ? undefined
              : lastRound && lastRound.endedAt && roundHasPrizes(lastRound)
                ? () => {
                    setProjecting(false);
                    openPresentation(lastRound);
                  }
                : undefined
          }
          onClose={() => setProjecting(false)}
        />
      )}

      {presentingAward && presentingAward.winners.length > 0 && (
        // Trao giải: một nhịp duy nhất "Và giải … là…" → đội thắng (đồng giải thì cùng bục).
        <ResultsPresentation
          title={view.title}
          rows={presentingAward.winners.map((team) => ({
            team,
            rank: 1,
            prize: presentingAward.title,
            tied: presentingAward.winners.length > 1,
          }))}
          prizeNames={[presentingAward.title]}
          intro={{ kicker: `Giải ${presentingAward.number}/${awards.length}`, heading: presentingAward.title, sub: 'Ai sẽ nhận?' }}
          cheer
          onClose={closeStage}
          onFinished={
            manage && !presentingAward.publishedAt && window.innerWidth >= 1024
              ? () => onPresentationFinished(presentingAward.id)
              : undefined
          }
        />
      )}

      {showSummary && (
        <AwardsSummaryStage
          title={view.title}
          awards={awards}
          onClose={closeStage}
        />
      )}

      {!awardsMode && presentingRound?.results && (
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
      {/* Trao giải: giải được chọn không còn "chưa bầu" (người khác vừa mở) → không hiện hộp nữa. */}
      {dialog === 'round' && (!awardsMode || awards.some((a) => a.id === awardToOpen && a.status === 'PENDING')) && (
        <OpenRoundDialog
          // key theo giải: đổi giải thì dựng lại hộp (ô tên giải không giữ tên của giải cũ).
          key={awardToOpen ?? 'next-round'}
          view={view}
          number={nextNumber}
          award={awardsMode ? awards.find((a) => a.id === awardToOpen && a.status === 'PENDING') ?? null : null}
          onClose={() => {
            setDialog(null);
            setAwardToOpen(null);
          }}
          onOpened={(title) => {
            setDialog(null);
            setAwardToOpen(null);
            toast.success(`Đã mở bầu ${title} — học viên bầu được rồi`);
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
        danger={pending?.kind === 'remove' || (pending?.kind === 'resolve' && pending.action === 'SKIP') || (pending?.kind === 'end' && (view.status === 'CHECKIN' || (awardsMode && !allAwardsDone)))}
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
  if (p.kind === 'endRound') return view.mode === 'AWARDS' ? 'Chốt phiếu giải này?' : 'Kết thúc vòng này?';
  if (p.kind === 'publishAward') return `Công bố giải “${p.award.title}”, không trình chiếu?`;
  if (p.kind === 'resolve') {
    return p.action === 'REVOTE'
      ? `Bầu lại giải “${p.award.title}”?`
      : p.action === 'CO_WINNERS'
        ? `Trao đồng giải “${p.award.title}”?`
        : `Không trao giải “${p.award.title}”?`;
  }
  if (p.kind === 'end') return view.status === 'CHECKIN' ? 'Đóng lớp mà không bầu?' : 'Kết thúc lớp?';
  if (p.kind === 'publish') return roundHasPrizes(p.round) ? `Công bố ${p.round.title}, không trình chiếu?` : `Công bố ${p.round.title}?`;
  return 'Xoá khỏi danh sách?';
}

function confirmDescription(p: Pending, view: VoteHostView, openRound: HostRound | null): string {
  if (!p) return '';
  const voted = openRound ? `${openRound.title}: đã bầu ${openRound.voted}/${openRound.attended}. ` : '';
  if (p.kind === 'endRound') {
    return view.mode === 'AWARDS'
      ? `${voted}Khoá phiếu giải này. Một ${openRound?.target === 'PERSON' ? 'người' : 'đội'} nhiều phiếu nhất thì trao luôn; hoà thì bạn chọn bầu lại hoặc trao đồng giải (màn chiếu chưa hiện gì).`
      : `${voted}Khoá phiếu vòng này, ra kết quả vòng. Lớp vẫn mở — bạn mở vòng tiếp theo khi sẵn sàng.`;
  }
  if (p.kind === 'publishAward') {
    return `Điện thoại học viên sẽ hiện ngay ${p.award.target === 'PERSON' ? 'người' : 'đội'} nhận giải: ${p.award.winners.join(', ') || '—'}.`;
  }
  if (p.kind === 'resolve') {
    const teams = p.award.tieTeams.join(', ');
    return p.action === 'REVOTE'
      ? `Mở ngay một lượt bầu mới${p.award.status === 'TIE' ? ` chỉ gồm ${p.award.target === 'PERSON' ? 'những người' : 'các đội'} đang hoà (${teams})` : ''} — điện thoại học viên tự hiện phiếu. Phiếu lượt trước không tính nữa.`
      : p.action === 'CO_WINNERS'
        ? `${teams} cùng nhận giải này. Không hoàn tác được.`
        : `Giải này sẽ không trao cho ${p.award.target === 'PERSON' ? 'ai' : 'đội nào'} — học viên thấy “Không trao giải này”. Không hoàn tác được.`;
  }
  if (p.kind === 'end') {
    if (view.status === 'CHECKIN') {
      return `Lớp chưa bắt đầu bầu (${view.progress.attended} người đã điểm danh). Đóng bây giờ thì lớp kết thúc hẳn, không có bầu chọn và không có kết quả — dùng khi mở nhầm hoặc buổi bị huỷ.`;
    }
    if (view.mode === 'AWARDS') {
      const left = view.awards.filter((a) => a.status !== 'AWARDED' && a.status !== 'NOT_AWARDED');
      const ties = view.awards.filter((a) => a.status === 'TIE' || a.status === 'NO_VOTES');
      // Giải đang hoà không tự xử lý khi kết thúc: nói trước, và sau đó vẫn trao đồng giải / không trao được.
      const tieNote = ties.length
        ? ` ${ties.map((a) => `“${a.title}”`).join(', ')} đang ${ties.length === 1 && ties[0].status === 'NO_VOTES' ? 'không có phiếu' : 'hoà'} — sau khi kết thúc không bầu lại được nữa; bạn vẫn chọn ${ties.every((a) => a.status === 'NO_VOTES') ? '“không trao”' : '“trao đồng giải” hoặc “không trao”'} ở thẻ giải, học viên thấy ngay.`
        : '';
      return left.length
        ? `Còn ${left.length} giải chưa trao (${left.map((a) => a.title).join(', ')}) — kết thúc bây giờ thì ${openRound ? 'giải đang bầu được chốt luôn, ' : ''}các giải chưa bầu sẽ không được trao. Các giải đã trao được công bố cho học viên.${tieNote}`
        : (() => {
            const unpub = view.awards.filter((a) => a.status === 'AWARDED' && !a.publishedAt);
            return unpub.length
              ? `Đã xong các giải. Còn ${unpub.length} giải chưa công bố (${unpub.map((a) => a.title).join(', ')}) — kết thúc lớp sẽ hiện ngay cho học viên, không qua trình chiếu.`
              : 'Đã xong các giải. Kết thúc lớp sẽ công bố bảng tổng kết cho mọi học viên.';
          })();
    }
    return `${openRound ? `${openRound.title} đang mở sẽ kết thúc luôn (đã bầu ${openRound.voted}/${openRound.attended}). ` : ''}Kết thúc lớp là đóng hẳn buổi — không mở thêm vòng nào nữa. Học viên chỉ thấy kết quả từng vòng sau khi bạn trình chiếu / công bố.`;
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
  if (p.kind === 'endRound') return view.mode === 'AWARDS' ? 'Chốt phiếu' : 'Kết thúc vòng';
  if (p.kind === 'publishAward') return 'Công bố';
  if (p.kind === 'resolve') return p.action === 'REVOTE' ? 'Mở bầu lại' : p.action === 'CO_WINNERS' ? 'Trao đồng giải' : 'Không trao';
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
            {round.voted}/{round.attended} người đã bầu · {round.candidateTeams.length} team trên phiếu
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
              <LateAddsNote items={lateAdds.filter((l) => !round.endedAt || l.addedAt <= round.endedAt)} />
            </div>
          ) : (
            <p className="mt-1 text-[13px] text-[#9CA3AF]">Đang ẩn để không lộ kết quả nếu màn hình đang chiếu.</p>
          )}
        </div>
      )}
    </section>
  );
}

const AWARD_STATUS_LABEL: Record<VoteHostAward['status'], string> = {
  PENDING: 'Chưa bầu',
  OPEN: 'Đang bầu',
  TIE: 'Hoà phiếu — cần xử lý',
  NO_VOTES: 'Không có phiếu — cần xử lý',
  AWARDED: 'Đã trao',
  NOT_AWARDED: 'Không trao',
  WAITING: 'Chờ công bố',
};

/** Một giải (trao giải theo hạng mục): trạng thái, xử lý hoà, trình chiếu / công bố đội thắng, chi tiết phiếu. */
function AwardCard({
  award,
  rounds,
  attended,
  manage,
  classOpen,
  canOpen,
  busy,
  onOpen,
  onResolve,
  onPresent,
  onPublish,
}: {
  award: VoteHostAward;
  rounds: HostRound[];
  attended: number;
  manage: boolean;
  classOpen: boolean;
  canOpen: boolean;
  busy: boolean;
  onOpen: () => void;
  onResolve: (action: ResolveAwardAction) => void;
  onPresent: () => void;
  onPublish: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [revealWinner, setRevealWinner] = useState(false);
  const open = rounds.find((r) => r.id === award.openRoundId) ?? null;
  const needsDecision = award.status === 'TIE' || award.status === 'NO_VOTES';
  const tone =
    award.status === 'AWARDED'
      ? 'bg-[#22C55E]/10 text-[#15803D] dark:text-[#4ADE80]'
      : needsDecision
        ? 'bg-[#EF4444]/10 text-[#B91C1C] dark:text-[#FCA5A5]'
        : award.status === 'OPEN'
          ? 'bg-[#FFF8E7] text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]'
          : 'bg-[#F3F4F6] text-[#6B7280] dark:bg-white/[0.06] dark:text-gray-400';
  const withVotes = rounds.filter((r) => r.results);
  return (
    <section className={cn(cardClass, needsDecision && manage && 'border-[#EF4444]/40')}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold tabular-nums text-[#9CA3AF]">Giải {award.number}</span>
            <h3 className="text-[18px] font-semibold text-[#111827] [overflow-wrap:anywhere] dark:text-white">{award.title}</h3>
            <span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-medium', tone)}>{AWARD_STATUS_LABEL[award.status]}</span>
            {award.target === 'PERSON' && (
              <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[12px] font-medium text-[#4338CA] dark:bg-[#6366F1]/15 dark:text-[#A5B4FC]">Cá nhân</span>
            )}
            {award.status === 'AWARDED' && award.publishedAt && (
              <span className="rounded-full bg-[#22C55E]/10 px-2.5 py-0.5 text-[12px] font-medium text-[#15803D] dark:text-[#4ADE80]">
                Học viên đã thấy
              </span>
            )}
          </div>
          <p className="mt-1 text-[14px] text-[#6B7280] [overflow-wrap:anywhere] dark:text-gray-400">
            {award.status === 'OPEN' && open && `${open.parentRoundId ? 'Đang bầu lại' : 'Đang bầu'} · đã bầu ${open.voted}/${open.attended}`}
            {award.status === 'AWARDED' &&
              (award.winners.length && !award.publishedAt && !revealWinner ? (
                // Chưa công bố: ẩn tên đội thắng — laptop hay nhân bản lên máy chiếu, lộ trước màn trình chiếu.
                <button type="button" onClick={() => setRevealWinner(true)} className="inline-flex items-center gap-1.5 font-medium text-[#8A6410] dark:text-[#F4B63D]">
                  <EyeOff className="h-4 w-4" /> Đã có {award.target === 'PERSON' ? 'người' : 'đội'} thắng · ẩn tới khi công bố — bấm để xem
                </button>
              ) : award.winners.length ? (
                <>
                  <Trophy className="mr-1 inline h-4 w-4 text-[#F4B63D]" />
                  <b className="text-[#111827] dark:text-white">{award.winners.join(' & ')}</b>
                  {award.winners.length > 1 && ' (đồng giải)'}
                </>
              ) : (
                'Kết quả hiện cho bạn sau khi người tổ chức công bố'
              ))}
            {award.status === 'TIE' &&
              (award.tieTeams.length ? `Hoà phiếu giữa ${award.tieTeams.join(', ')}. Màn chiếu chưa hiện gì.` : 'Hoà phiếu — chờ người tổ chức xử lý.')}
            {award.status === 'NO_VOTES' && (award.target === 'PERSON' ? 'Không ai nhận phiếu.' : 'Không đội nào nhận phiếu.')}
            {award.status === 'NOT_AWARDED' && 'Người tổ chức chọn không trao giải này.'}
            {award.status === 'PENDING' && 'Chưa mở bầu.'}
          </p>
        </div>

        {manage && award.status === 'PENDING' && canOpen && (
          <ActionButton variant="secondary" disabled={busy} onClick={onOpen}>
            Mở bầu giải này
          </ActionButton>
        )}
        {manage && needsDecision && (
          <div className="flex flex-wrap gap-2">
            {classOpen && (
              <ActionButton disabled={busy} onClick={() => onResolve('REVOTE')}>
                {award.status === 'TIE' ? `Bầu lại giữa ${award.target === 'PERSON' ? 'những người' : 'các đội'} đang hoà` : 'Bầu lại'}
              </ActionButton>
            )}
            {award.status === 'TIE' && (
              <ActionButton variant="secondary" disabled={busy} onClick={() => onResolve('CO_WINNERS')}>
                Trao đồng giải
              </ActionButton>
            )}
            {/* Lớp đã kết thúc (không bầu lại được nữa): giải hoà cũng phải đóng được ở dạng "không trao". */}
            {/* Hoà mà không muốn trao cho ai cũng được chọn — không chỉ khi không có phiếu. */}
            {(award.status === 'NO_VOTES' || award.status === 'TIE') && (
              <ActionButton variant="secondary" disabled={busy} onClick={() => onResolve('SKIP')}>
                Không trao giải này
              </ActionButton>
            )}
          </div>
        )}
        {award.status === 'AWARDED' && award.winners.length > 0 && (
          <div className="flex flex-col items-start gap-1">
            {/* Đã công bố → chỉ còn "Chiếu lại" (nút phụ) — không tranh nút vàng với bước tiếp theo. */}
            <ActionButton variant={award.publishedAt ? 'secondary' : 'primary'} onClick={onPresent}>
              <Presentation className="h-4 w-4" /> {award.publishedAt ? 'Chiếu lại' : 'Trình chiếu'}
            </ActionButton>
            <span className="text-[12px] text-[#9CA3AF]">Hiện trên màn hình này</span>
          </div>
        )}
        {manage && award.status === 'AWARDED' && !award.publishedAt && (
          <ActionButton variant="secondary" onClick={onPublish}>
            Công bố ngay
          </ActionButton>
        )}
      </div>

      {manage && withVotes.length > 0 && (
        <div className="mt-4 border-t border-[#F1F3F6] pt-3 dark:border-white/[0.06]">
          <button type="button" onClick={() => setShowDetails((s) => !s)} className="flex w-full items-center justify-between text-left">
            <span className="text-[14px] font-medium text-[#374151] dark:text-gray-300">Chi tiết số phiếu</span>
            <span className="flex items-center gap-1.5 text-[14px] font-medium text-[#8A6410] dark:text-[#F4B63D]">
              {showDetails ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showDetails ? 'Ẩn' : 'Hiện'}
            </span>
          </button>
          {showDetails ? (
            <div className="mt-3 space-y-4">
              {withVotes.map((r) => (
                <div key={r.id}>
                  {withVotes.length > 1 && <div className="mb-1.5 text-[13px] font-semibold text-[#6B7280]">{r.title}</div>}
                  <VotesTable rows={r.results ?? []} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-[13px] text-[#9CA3AF]">Đang ẩn để không lộ kết quả nếu màn hình đang chiếu.</p>
          )}
        </div>
      )}
    </section>
  );
}

/** Số phiếu từng đội (chỉ người tổ chức) — không có cột giải: trao giải chỉ có đội thắng. */
function VotesTable({ rows }: { rows: NonNullable<HostRound['results']> }) {
  return (
    <ul className="divide-y divide-[#F1F3F6] rounded-[12px] border border-[#F1F3F6] dark:divide-white/[0.06] dark:border-white/[0.06]">
      {rows.map((r) => (
        <li key={r.team} className="flex items-center justify-between px-3.5 py-2 text-[14px]">
          <span className="text-[#111827] [overflow-wrap:anywhere] dark:text-gray-100">{r.team}</span>
          <span className="tabular-nums font-semibold text-[#374151] dark:text-gray-300">{r.votes ?? 0} phiếu</span>
        </li>
      ))}
    </ul>
  );
}

/** Bảng tổng kết "N giải đã trao" trên trang người tổ chức. */
function AwardsSummaryCard({ title, awards, onProject }: { title: string; awards: VoteHostAward[]; onProject: () => void }) {
  const given = awards.filter((a) => a.status === 'AWARDED');
  // Còn giải đã trao mà chưa công bố: chưa chiếu tổng kết được (màn tổng kết không hiện giải chưa công bố).
  const unpublished = given.filter((a) => !a.publishedAt).length;
  return (
    <section className={cn(cardClass, 'border-[#F4B63D]/50')}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[20px] font-bold text-[#111827] dark:text-white">
            <Trophy className="h-6 w-6 text-[#F4B63D]" /> Tổng kết: {given.length} giải đã trao
            {unpublished > 0 && <span className="text-[14px] font-medium text-[#8A6410] dark:text-[#F4B63D]">· {unpublished} chưa công bố</span>}
          </h2>
          <p className="mt-1 text-[14px] text-[#6B7280] [overflow-wrap:anywhere] dark:text-gray-400">
            {unpublished > 0 ? 'Trình chiếu / công bố hết các giải rồi mới chiếu tổng kết.' : title}
          </p>
        </div>
        <ActionButton variant={unpublished > 0 ? 'secondary' : 'primary'} disabled={unpublished > 0} onClick={onProject}>
          <Maximize2 className="h-4 w-4" /> Chiếu tổng kết
        </ActionButton>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {awards.map((a) => (
          <div key={a.id} className="rounded-[16px] border border-[#E8EBEF] px-4 py-3 dark:border-white/[0.07]">
            <div className="text-[13px] font-medium text-[#8A6410] [overflow-wrap:anywhere] dark:text-[#F4B63D]">{a.title}</div>
            {/* break-word (không anywhere): không ngắt giữa tên "A1 / K2 Chi". */}
            <div className="mt-1 text-[17px] font-bold text-[#111827] [overflow-wrap:break-word] dark:text-white">
              {a.status === 'AWARDED'
                ? a.publishedAt
                  ? a.winners.join(' & ') || '—'
                  : // Chưa công bố: trang này hay được nhân bản lên máy chiếu — không lộ người thắng.
                    'Chờ công bố'
                : a.status === 'NOT_AWARDED'
                  ? 'Không trao'
                  : a.status === 'WAITING'
                    ? 'Chờ công bố'
                    : 'Chưa trao'}
            </div>
            {a.target === 'PERSON' && <div className="mt-0.5 text-[12px] text-[#9CA3AF]">Cá nhân</div>}
          </div>
        ))}
      </div>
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