'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, CheckCircle2, Hourglass, Loader2, Lock, RotateCw, Trophy, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  fetchJoinInfo,
  fetchMyView,
  joinClass,
  leaveClass,
  submitBallot,
  voteApiError,
  VOTE_POLL_MS,
} from '@/lib/vote-class/api';
import { usePoll } from '@/lib/vote-class/use-poll';
import type { VoteJoinInfo, VoteMyView } from '@/types/vote-class';
import { LateAddsNote, ResultsTable } from '@/components/vote-class/shared';
import { ConfirmDialog } from '@/components/lucky-spin/ConfirmDialog';

/**
 * Trang học viên trên điện thoại (mở từ QR). Layout tối giản (không header dashboard), chữ ≥15px,
 * nút chính cao 56px dính đáy màn hình trong tầm ngón cái.
 */

const MAX_CHOICES = 3;
const LIST_PATH = '/dashboard/tools/class-vote';
const BIG_BTN =
  'flex h-14 w-full items-center justify-center gap-2 rounded-[16px] text-[17px] font-semibold transition-all active:scale-[0.99] disabled:cursor-not-allowed';
const PRIMARY_BTN = `${BIG_BTN} bg-[#F4B63D] text-[#111827] hover:bg-[#E9A616] disabled:bg-[#F3E6BF] disabled:text-[#A38B4A] dark:disabled:bg-[#F4B63D]/20 dark:disabled:text-[#F4B63D]/50`;
const CARD = 'rounded-[20px] border border-[#E8EBEF] bg-white p-5 dark:border-white/[0.07] dark:bg-[#141821]';

export default function VoteJoinPage() {
  return (
    <Suspense fallback={<Spinner text="Đang tải..." />}>
      <VoteJoinContent />
    </Suspense>
  );
}

type Stage =
  | { kind: 'loading' }
  /** retry: chỉ khi lỗi mạng — link sai / lớp không có thì bấm lại cũng vô ích. */
  | { kind: 'error'; message: string; retry: boolean }
  | { kind: 'join'; info: VoteJoinInfo }
  | { kind: 'joined' };

function VoteJoinContent() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('t') ?? '';
  const [stage, setStage] = useState<Stage>({ kind: 'loading' });
  const [joining, setJoining] = useState(false);
  const startedRef = useRef(false);

  const goJoined = useCallback(() => {
    // Bỏ mã khỏi thanh địa chỉ: chụp/chia sẻ màn hình sau đó không lộ mã cho người vắng mặt.
    router.replace(`/dashboard/class-vote/${id}`);
    setStage({ kind: 'joined' });
  }, [id, router]);

  const start = useCallback(async () => {
    setStage({ kind: 'loading' });
    if (!token) {
      setStage({ kind: 'joined' }); // mở từ danh sách lớp / QR mở phiếu: ClassView tự báo nếu chưa ở trong lớp
      return;
    }
    try {
      const info = await fetchJoinInfo(id, token);
      if (info.joined) goJoined();
      else if (info.canJoin && !info.needsTeam && !info.needsTeamChoice) {
        // Quét QR = điểm danh: tài khoản có đúng 1 team thì vào luôn, khỏi bấm gì thêm.
        await joinClass(id, token);
        goJoined();
      } else setStage({ kind: 'join', info });
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setStage({
        kind: 'error',
        message: voteApiError(err, 'Không vào được lớp. Kiểm tra mạng rồi thử lại.'),
        retry: !status || status >= 500,
      });
    }
  }, [id, token, goJoined]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    start();
  }, [start]);

  const doJoin = async (teamName: string) => {
    setJoining(true);
    try {
      await joinClass(id, token, teamName);
      goJoined();
    } catch (err) {
      toast.error(voteApiError(err, 'Không điểm danh được'));
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-lg overflow-x-hidden px-4 pb-32 pt-5 [overflow-wrap:anywhere]">
      {stage.kind === 'loading' && <Spinner text="Đang điểm danh..." />}
      {stage.kind === 'error' && (
        <Notice
          title="Chưa vào được lớp"
          text={stage.retry ? stage.message : `${stage.message.replace(/[.\s]+$/, '')}. Kiểm tra lại link, hoặc quét mã QR đang chiếu trên màn hình.`}
        >
          {stage.retry && (
            <button type="button" onClick={start} className={cn(PRIMARY_BTN, 'mt-5')}>
              <RotateCw className="h-5 w-5" /> Thử lại
            </button>
          )}
        </Notice>
      )}
      {stage.kind === 'join' && (
        <JoinStep info={stage.info} token={token} joining={joining} onJoin={doJoin} onJoined={goJoined} onRetry={start} />
      )}
      {stage.kind === 'joined' && <ClassView classId={id} />}
    </div>
  );
}

function Spinner({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-28 text-[16px] text-[#6B7280]">
      <Loader2 className="h-8 w-8 animate-spin text-[#F4B63D]" />
      {text}
    </div>
  );
}

function Notice({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className={cn(CARD, 'mt-10 text-center')}>
      <div className="text-[19px] font-semibold text-[#111827] dark:text-white">{title}</div>
      <p className="mt-2 text-[16px] leading-relaxed text-[#6B7280] dark:text-gray-400">{text}</p>
      {children}
      <Link href={LIST_PATH} className="mt-3 inline-flex min-h-11 items-center px-3 text-[15px] text-[#6B7280] underline">
        Về danh sách lớp
      </Link>
    </div>
  );
}

/** Màn này không còn gì để chờ: lớp kết thúc, mình là người tổ chức, hoặc mã QR sai. */
const isFinalJoinState = (info: VoteJoinInfo) =>
  info.status === 'ENDED' || info.reason === 'HOST' || info.reason === 'BAD_TOKEN';

function JoinStep({
  info: initialInfo,
  token,
  joining,
  onJoin,
  onJoined,
  onRetry,
}: {
  info: VoteJoinInfo;
  token: string;
  joining: boolean;
  onJoin: (team: string) => void;
  onJoined: () => void;
  onRetry: () => void;
}) {
  const router = useRouter();
  const [info, setInfo] = useState(initialInfo);
  const [team, setTeam] = useState('');
  const [filter, setFilter] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const final = isFinalJoinState(info);

  useEffect(() => setInfo(initialInfo), [initialInfo]);

  // Hỏi lại lớp vài giây một lần: được người tổ chức thêm tay → tự mở phiếu; lớp đóng / kết thúc /
  // hết chỗ thêm muộn trong lúc đang chờ hay đang chọn team → màn đổi theo, không đứng yên.
  useEffect(() => {
    if (final) return;
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await fetchJoinInfo(info.id, token);
        if (next.joined) onJoined();
        // Hết bị chặn (vd lớp kia vừa kết thúc khi đang ở màn "Bạn đang ở một lớp khác") mà tài khoản có
        // đúng 1 team → điểm danh như lúc mới quét, không rơi xuống màn chọn team rỗng.
        else if (next.canJoin && !next.needsTeam && !next.needsTeamChoice) onRetry();
        else setInfo(next);
      } catch {
        /* thử lại lần sau */
      }
    }, VOTE_POLL_MS);
    return () => clearInterval(timer);
  }, [final, info.id, token, onJoined]);

  if (info.removed && !info.canJoin) {
    return (
      <Notice
        title="Bạn đã bị xoá khỏi lớp"
        text={
          info.status === 'ENDED'
            ? `Người tổ chức đã xoá bạn khỏi lớp “${info.title}”. Lớp đã kết thúc.`
            : `Người tổ chức đã xoá bạn khỏi lớp “${info.title}” nên quét lại QR cũng không vào được. Nếu nhầm, giơ tay báo người tổ chức để được thêm lại — trang sẽ tự mở khi bạn được thêm.`
        }
      />
    );
  }
  if (info.reason === 'CLOSED') {
    if (info.status === 'ENDED') {
      return (
        <Notice
          title={info.title}
          text={
            info.votingAt
              ? 'Lớp đã kết thúc — không vào lớp này được nữa.'
              : 'Người tổ chức đã đóng lớp trước khi bầu — lớp này không có bầu chọn.'
          }
        />
      );
    }
    if (info.lateAddsLeft <= 0) {
      return (
        <Notice
          title={info.title}
          text="Lớp đang bầu chọn và đã đủ 3 người được thêm muộn — người tổ chức không thêm được ai nữa."
        />
      );
    }
    return (
      <Notice
        title={info.title}
        text={`Lớp đang bầu chọn nên QR đã đóng. Giơ tay báo người tổ chức để được thêm vào lớp (còn ${info.lateAddsLeft} chỗ cho người đến muộn).`}
      >
        <div className="mt-5 flex items-center justify-center gap-2 text-[15px] text-[#8A6410] dark:text-[#F4B63D]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#F4B63D]" /> Trang sẽ tự mở phiếu khi bạn được thêm
        </div>
      </Notice>
    );
  }
  if (info.reason === 'HOST') {
    return (
      <Notice title={info.title} text="Bạn là người tổ chức lớp này nên không điểm danh vào lớp của mình.">
        <Link href={`/dashboard/tools/class-vote/host/${info.id}`} className={cn(PRIMARY_BTN, 'mt-5')}>
          Mở bảng điều khiển lớp
        </Link>
      </Notice>
    );
  }
  if (info.reason === 'BAD_TOKEN') {
    return <Notice title={info.title} text="Mã này đã hết hạn — quét lại mã đang chiếu trên màn hình." />;
  }
  if (info.reason === 'BUSY' && info.busyIn) {
    const busyIn = info.busyIn;
    // Một chạm: rời lớp cũ rồi điểm danh lớp này (người quét nhầm lớp phòng bên hay gặp).
    const switchHere = async () => {
      setLeaving(true);
      try {
        await leaveClass(busyIn.id);
        onRetry();
      } catch (err) {
        toast.error(voteApiError(err, 'Chưa rời được lớp kia'));
        setLeaving(false);
      }
    };
    return (
      <Notice
        title="Bạn đang ở một lớp khác"
        text={`Bạn đã điểm danh lớp “${busyIn.title}” (${busyIn.ownerName}) và chưa bầu. Mỗi lúc chỉ ở được một lớp.`}
      >
        <button type="button" disabled={leaving} onClick={() => setConfirmSwitch(true)} className={cn(PRIMARY_BTN, 'mt-5')}>
          {leaving && <Loader2 className="h-5 w-5 animate-spin" />} Rời lớp kia và vào lớp “{info.title}”
        </button>
        {/* replace, không push: link QR lớp này (có mã) không được nằm lại trong lịch sử — bấm Back sau đó
            sẽ mở lại link và tự điểm danh vào lớp mình vừa từ chối. Nút an toàn đủ to, không phải dòng chữ nhỏ. */}
        <button
          type="button"
          onClick={() => router.replace(`/dashboard/class-vote/${busyIn.id}`)}
          className="mt-3 flex min-h-12 w-full items-center justify-center rounded-[16px] border border-[#D6DAE1] px-4 text-[16px] font-medium text-[#111827] dark:border-white/[0.09] dark:text-gray-100"
        >
          Không, quay lại lớp “{busyIn.title}”
        </button>
        <ConfirmDialog
          open={confirmSwitch}
          danger
          title={`Rời lớp “${busyIn.title}”?`}
          description="Bạn chưa bầu ở lớp đó. Nếu lớp đó đang bầu chọn thì QR đã đóng — rời rồi chỉ người tổ chức thêm lại được (tính vào 3 lượt thêm muộn)."
          confirmLabel="Rời lớp kia"
          onConfirm={() => {
            setConfirmSwitch(false);
            switchHere();
          }}
          onCancel={() => setConfirmSwitch(false)}
        />
      </Notice>
    );
  }

  const allOptions = info.needsTeamChoice ? info.myTeams : info.teamOptions;
  const options = filter.trim()
    ? allOptions.filter((t) => t.toLowerCase().includes(filter.trim().toLowerCase()))
    : allOptions;
  return (
    <div className="space-y-4">
      <Link
        href={LIST_PATH}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-[14px] text-[#6B7280] hover:text-[#111827] dark:text-gray-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Danh sách lớp
      </Link>
      <div>
        <div className="text-[14px] text-[#6B7280]">Điểm danh · {info.title}</div>
        <h1 className="mt-1 text-[24px] font-bold leading-tight text-[#111827] dark:text-white">
          {info.needsTeamChoice ? 'Bạn đại diện team nào?' : 'Bạn thuộc team nào?'}
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#6B7280] dark:text-gray-400">
          {info.needsTeamChoice
            ? 'Bạn thuộc nhiều team. Mọi team của bạn đều sẽ không có trên phiếu của bạn.'
            : 'Tài khoản chưa có team. Người tổ chức sẽ xác nhận lại.'}
        </p>
      </div>
      {allOptions.length > 8 && (
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Gõ để tìm team…"
          className="h-12 w-full rounded-[14px] border border-[#DCE1E7] bg-white px-4 text-[16px] outline-none focus:border-[#F4B63D] dark:border-white/[0.09] dark:bg-white/[0.03] dark:text-white"
        />
      )}
      <div className="space-y-2">
        {options.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTeam(t)}
            className={cn(
              'flex min-h-14 w-full items-center justify-between rounded-[16px] border-2 px-4 text-left text-[16px] font-medium transition-colors',
              team === t
                ? 'border-[#F4B63D] bg-[#FFF8E7] text-[#111827] dark:bg-[#F4B63D]/10 dark:text-white'
                : 'border-[#E8EBEF] bg-white text-[#111827] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-gray-100',
            )}
          >
            {t}
            {team === t && <CheckCircle2 className="h-5 w-5 text-[#F4B63D]" />}
          </button>
        ))}
        {options.length === 0 && (
          <p className="text-[15px] text-[#6B7280]">
            {allOptions.length ? 'Không có team nào khớp.' : 'Không có team nào để chọn — báo người tổ chức.'}
          </p>
        )}
      </div>
      <BottomBar>
        <button type="button" disabled={!team || joining} onClick={() => onJoin(team)} className={PRIMARY_BTN}>
          {joining && <Loader2 className="h-5 w-5 animate-spin" />} Điểm danh
        </button>
      </BottomBar>
    </div>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E8EBEF] bg-white/95 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 backdrop-blur dark:border-white/[0.07] dark:bg-[#0B0E14]/95">
      <div className="mx-auto max-w-lg">{children}</div>
    </div>
  );
}

/** Bỏ dấu tiếng Việt + chữ thường để so khớp ô tìm: "Nguyễn Đức" → "nguyen duc". */
function foldVi(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** "A, B và C" — liệt kê tên gọn, không lặp "và". */
function joinVi(items: string[]) {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`;
}

/** Tên giải gốc của một lượt bầu: "Giải C · bầu lại (lần 2)" → "Giải C". */
function plainTitle(title: string) {
  return title.replace(/ · bầu lại.*$/, '');
}

/** Sau khi điểm danh: chờ mở vòng → bầu vòng → chờ vòng sau → … → lớp kết thúc; kết quả từng vòng khi công bố. */
function ClassView({ classId }: { classId: string }) {
  const router = useRouter();
  const [stop, setStop] = useState(false);
  const fetcher = useCallback((signal: AbortSignal) => fetchMyView(classId, signal), [classId]);
  const { data: view, error, offline, runAction } = usePoll<VoteMyView>(fetcher, stop);
  const [selected, setSelected] = useState<string[]>([]);
  /** Giải cá nhân: ô tìm tên trên phiếu. */
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState<'submit' | 'blank' | 'leave' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Lỗi gửi phiếu ở lại trên màn tới khi gửi được — toast tự tắt thì chỉ còn banner "đang thử lại",
  // dễ tưởng phiếu đang được tự gửi lại.
  const [submitError, setSubmitError] = useState('');

  const currentRoundId = view?.currentRound?.id ?? null;
  // Vòng của hộp "Nộp phiếu?" lúc mở hộp — vòng đổi trong lúc hộp đang mở thì hộp tự đóng, và phiếu (nếu có)
  // luôn gửi kèm vòng cũ để BE từ chối, không bao giờ ghi nhầm (thành phiếu trắng) sang vòng mới.
  const confirmRoundRef = useRef<string | null>(null);
  useEffect(() => {
    setConfirm((c) => (c === 'submit' || c === 'blank') && confirmRoundRef.current !== currentRoundId ? null : c);
  }, [currentRoundId]);
  const askConfirm = (what: 'submit' | 'blank') => {
    confirmRoundRef.current = currentRoundId;
    setConfirm(what);
  };
  // Lượt bầu bị chốt khi mình đang chọn dở (chưa nộp): báo rõ và GIỮ trên màn tới khi bấm "Đã hiểu" —
  // trước đây hộp xác nhận tự đóng, các team đang chọn biến mất mà không một lời nào.
  const [lostNotice, setLostNotice] = useState('');
  const currentTitle = view?.currentRound ? plainTitle(view.currentRound.title) : '';
  const votedNow = !!view?.rounds.find((r) => r.id === currentRoundId)?.myVoted;
  const prevRoundRef = useRef<{ id: string | null; title: string; voted: boolean; picked: number }>({
    id: null,
    title: '',
    voted: false,
    picked: 0,
  });
  useEffect(() => {
    const prev = prevRoundRef.current;
    if (prev.id && prev.id !== currentRoundId && !prev.voted && prev.picked > 0) {
      setLostNotice(`“${prev.title}” đã chốt phiếu — ${prev.picked} lựa chọn của bạn CHƯA được gửi.`);
    }
    prevRoundRef.current = { id: currentRoundId, title: currentTitle, voted: votedNow, picked: selected.length };
  }, [currentRoundId, currentTitle, votedNow, selected.length]);
  // Lựa chọn giữ qua tải lại trang, theo từng vòng (mất mạng lúc nộp rồi tải lại thì không phải chọn lại;
  // sang vòng mới thì bắt đầu phiếu trống).
  const draftKey = currentRoundId ? `vote-draft:${classId}:${currentRoundId}` : null;

  useEffect(() => {
    setSubmitError('');
    setQuery('');
    if (!draftKey) {
      setSelected([]);
      return;
    }
    try {
      setSelected(JSON.parse(sessionStorage.getItem(draftKey) ?? '[]'));
    } catch {
      setSelected([]);
    }
  }, [draftKey]);

  useEffect(() => {
    if (!draftKey) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(selected));
    } catch {
      /* bỏ qua */
    }
  }, [draftKey, selected]);

  // Lớp kết thúc và mọi vòng đã công bố: không còn gì thay đổi, thôi hỏi lại.
  useEffect(() => {
    setStop(
      !!view &&
        view.status === 'ENDED' &&
        (view.mode === 'AWARDS'
          ? view.awards.every((a) => a.status === 'PUBLISHED' || a.status === 'PENDING')
          : view.rounds.every((r) => r.results)),
    );
  }, [view]);

  const toggle = (team: string) =>
    setSelected((prev) =>
      prev.includes(team) ? prev.filter((t) => t !== team) : prev.length >= MAX_CHOICES ? prev : [...prev, team],
    );

  const doConfirm = async () => {
    const what = confirm;
    setConfirm(null);
    setSubmitting(true);
    try {
      if (what === 'leave') {
        await leaveClass(classId);
        toast.success('Đã rời lớp');
        router.push(LIST_PATH);
        return;
      }
      setSubmitError('');
      const roundId = confirmRoundRef.current;
      if (!roundId || roundId !== currentRoundId) {
        throw new Error('stale');
      }
      await runAction(() => submitBallot(classId, what === 'blank' ? [] : selected, roundId));
      setLostNotice('');
      if (draftKey) {
        try {
          sessionStorage.removeItem(draftKey);
        } catch {
          /* bỏ qua */
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'stale'
          ? `${currentTitle ? `Phiếu đang hiện là “${currentTitle}”` : 'Lượt bầu đã đổi'} — phiếu của bạn CHƯA được gửi.`
          : voteApiError(err, 'Phiếu CHƯA được gửi — kiểm tra mạng rồi bấm Nộp phiếu lại. Lựa chọn của bạn vẫn còn.');
      toast.error(msg);
      // Lượt bầu đã chốt (máy mất mạng lúc chốt): lỗi gắn với phiếu cũ, nên giữ ở thông báo trên cùng —
      // lỗi dưới nút Nộp bị xoá ngay khi phiếu giải mới hiện.
      if ((err instanceof Error && err.message === 'stale') || /đã chốt phiếu/.test(msg)) setLostNotice(msg);
      // Đã nộp ở tab / máy khác: lựa chọn vừa rồi KHÔNG được ghi — giữ thông báo (toast tắt nhanh, rồi màn hiện
      // "Bạn đã bầu: <lựa chọn của tab kia>" dễ tưởng lựa chọn của mình đã được ghi).
      else if (/đã nộp phiếu/i.test(msg)) {
        setLostNotice(
          `Bạn đã nộp phiếu ${view?.mode === 'AWARDS' ? 'giải' : 'vòng'} này ở tab hoặc máy khác — lựa chọn vừa rồi KHÔNG được ghi. Phiếu được tính là phiếu đã nộp trước.`,
        );
      } else setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!view) {
    if (!error) return <Spinner text="Đang tải lớp..." />;
    const ended = /đã kết thúc/i.test(error);
    if (/đã xoá bạn/i.test(error)) {
      return (
        <Notice
          title="Bạn đã bị xoá khỏi lớp"
          text={
            ended
              ? 'Người tổ chức đã xoá bạn khỏi danh sách lớp này. Lớp đã kết thúc.'
              : 'Người tổ chức đã xoá bạn khỏi danh sách lớp này (thường do điểm danh nhầm lớp). Nếu nhầm, giơ tay báo người tổ chức để được thêm lại — trang sẽ tự mở lại khi bạn được thêm.'
          }
        />
      );
    }
    if (ended) {
      return <Notice title="Lớp đã kết thúc" text="Bạn không tham gia lớp này nên không có phiếu hay kết quả để xem." />;
    }
    if (/đang bầu chọn/i.test(error)) {
      return (
        <Notice
          title="Lớp đang bầu chọn"
          text="QR đã đóng nên bạn không tự vào được nữa. Giơ tay báo người tổ chức để được thêm vào lớp — trang sẽ tự mở phiếu khi bạn được thêm."
        />
      );
    }
    return (
      <Notice
        title={/không tìm thấy/i.test(error) ? 'Không tìm thấy lớp' : 'Bạn không ở trong lớp này'}
        text={
          /không tìm thấy/i.test(error)
            ? 'Link có thể bị sai hoặc lớp đã bị xoá.'
            : 'Quét mã QR người tổ chức đang chiếu để điểm danh. Nếu lớp đã bắt đầu bầu, giơ tay báo người tổ chức.'
        }
      />
    );
  }

  const current = view.currentRound;
  const currentView = current ? view.rounds.find((r) => r.id === current.id) ?? null : null;
  const votedCurrent = !!currentView?.myVoted;
  // Vòng mở gần nhất theo lúc mở (vòng bầu lại của giải 1 có số lớn hơn giải 2 mở sau đó).
  const lastRound =
    view.rounds
      .filter((r) => r.openedAt)
      .sort((a, b) => (a.openedAt! < b.openedAt! ? -1 : 1))
      .pop() ?? null;
  const mine = view.candidates.filter((c) => c.isMine);
  const others = view.candidates.filter((c) => !c.isMine);
  // Giải cá nhân: phiếu là người trong lớp (giá trị gửi lên là mã người — luôn hiện bằng tên).
  const personBallot = current?.target === 'PERSON';
  const who = personBallot ? 'người' : 'team';
  const labelOf = (key: string) => view.candidates.find((c) => c.team === key)?.label ?? key;
  // Lớp đông: ô tìm tên để khỏi cuộn cả danh sách. Không phân biệt dấu ("nguyen" ra "Nguyễn") và thứ tự từ
  // ("Giang K2" ra "K2 Giang") — trên điện thoại ít ai gõ đủ dấu.
  const q = foldVi(query.trim());
  const qWords = q.split(/\s+/).filter(Boolean);
  const matched = personBallot && q ? others.filter((c) => qWords.every((w) => foldVi(`${c.label ?? c.team} ${c.teamName ?? ''}`).includes(w))) : others;
  // Người đã chọn luôn còn trên màn (bỏ chọn được) dù không khớp ô tìm.
  const shownOthers = personBallot && q ? others.filter((c) => matched.includes(c) || selected.includes(c.team)) : others;
  // "Tối đa 3" khi chỉ có 2 team để bầu là sai — giới hạn theo số team thật sự chọn được.
  // Bầu lại: chọn HẾT những người/đội mình được chọn thì phiếu không đổi được gì giữa họ — tối đa (số chọn được − 1),
  // ít nhất 1. (Người đang hoà chỉ thấy những người hoà còn lại.)
  const maxChoices = Math.min(MAX_CHOICES, others.length, current?.parentRoundId ? Math.max(1, others.length - 1) : MAX_CHOICES);
  // Trao giải: mỗi lượt bầu là một GIẢI — chữ trên màn đổi "vòng" → "giải".
  const awardsMode = view.mode === 'AWARDS';
  const unit = awardsMode ? 'giải' : 'vòng';
  const left = view.me.left;
  // Trao giải: không còn giải nào chưa bầu / đang bầu / chờ xử lý → chờ tổng kết.
  const awardsAllDone = awardsMode && view.awards.length > 0 && view.awards.every((a) => a.status !== 'PENDING' && a.status !== 'OPEN');
  const canLeave = view.status !== 'ENDED' && !left;
  // Team của mình không có trên phiếu vòng này (người tổ chức không chọn / vào muộn) — nói rõ để khỏi thắc mắc.
  const myTeamOffBallot = !!current && !personBallot && !!view.me.teamName && mine.length === 0;
  // Lớp đã đóng trước khi bầu (người tổ chức kết thúc lúc còn điểm danh).
  const closedWithoutVoting = view.status === 'ENDED' && view.rounds.length === 0;
  // Các vòng đã kết thúc, mới nhất trước — có kết quả (đã công bố) hoặc đang chờ công bố.
  const endedRounds = view.rounds.filter((r) => r.endedAt).slice().reverse();

  return (
    <div className="space-y-4">
      {/* Trang này không có header dashboard → luôn để một đường ra. */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={LIST_PATH}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-[14px] text-[#6B7280] hover:text-[#111827] dark:text-gray-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Danh sách lớp
        </Link>
        {/* Rời lớp: góc trên, xa nút Nộp phiếu / Bỏ phiếu trắng và tách khỏi tên lớp; đủ to cho ngón tay. */}
        {canLeave && view.status === 'VOTING' && (
          <button
            type="button"
            onClick={() => setConfirm('leave')}
            className="min-h-11 shrink-0 rounded-[12px] border border-[#E8EBEF] px-4 text-[14px] text-[#6B7280] dark:border-white/[0.08] dark:text-gray-400"
          >
            Rời lớp
          </button>
        )}
      </div>
      {/* Tên lớp xuống dòng (không cắt) — hai lớp cùng phần đầu tên vẫn phân biệt được. */}
      <div className="text-[15px] leading-snug text-[#6B7280] [overflow-wrap:anywhere] dark:text-gray-400">
        <b className="font-semibold text-[#111827] dark:text-white">{view.title}</b> · {view.me.teamName ?? 'chưa có team'}
      </div>
      {offline && (
        <div className="flex items-center gap-2 rounded-[14px] bg-[#FFF8E7] px-4 py-2.5 text-[14px] text-[#8A6410]">
          <WifiOff className="h-4 w-4" /> Mất kết nối — đang thử lại
        </div>
      )}
      {lostNotice && (
        <div role="alert" className="rounded-[14px] bg-[#FEF2F2] px-4 py-3 text-[14px] leading-relaxed text-[#B91C1C] dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]">
          {lostNotice}
          {current && !votedCurrent ? ' Phiếu bên dưới là lượt bầu mới.' : ''}
          <button
            type="button"
            onClick={() => setLostNotice('')}
            className="mt-2 flex min-h-11 items-center rounded-[10px] border border-[#B91C1C]/30 px-4 font-semibold dark:border-[#FCA5A5]/30"
          >
            Đã hiểu
          </button>
        </div>
      )}

      {view.status === 'CHECKIN' && (
        <div className={cn(CARD, 'py-10 text-center')}>
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#22C55E]" />
          <div className="mt-3 text-[22px] font-bold text-[#111827] dark:text-white">Đã điểm danh</div>
          <div className="mt-1 text-[16px] text-[#6B7280]">{view.me.teamName}</div>
          {view.me.teamPending && (
            <div className="mx-auto mt-4 max-w-xs rounded-[14px] bg-[#FFF8E7] px-4 py-3 text-[14px] leading-relaxed text-[#8A6410] dark:bg-[#F4B63D]/10 dark:text-[#F4B63D]">
              Bạn tự chọn team vì tài khoản chưa có team — đang chờ người tổ chức xác nhận. Nếu chọn nhầm, báo người tổ chức.
            </div>
          )}
          <div className="mt-8 flex items-center justify-center gap-2 text-[16px] text-[#111827] dark:text-gray-200">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#F4B63D]" />{' '}
            {awardsMode ? 'Chờ người tổ chức mở giải đầu tiên…' : 'Chờ người tổ chức mở vòng bầu…'}
          </div>
          <div className="mt-1 text-[14px] text-[#9CA3AF]">
            Đã có {view.progress.attended} người vào lớp · giữ trang này mở, {awardsMode ? 'phiếu từng giải' : 'các vòng bầu'} sẽ tự hiện
          </div>
          {awardsMode && view.awards.length > 0 && (
            <div className="mx-auto mt-4 max-w-sm rounded-[14px] bg-[#F9FAFB] px-4 py-3 text-[14px] leading-relaxed text-[#374151] dark:bg-white/[0.03] dark:text-gray-300">
              Hôm nay có {view.awards.length} giải: {view.awards.map((a) => a.title).join(' · ')}
            </div>
          )}
          <button type="button" onClick={() => setConfirm('leave')} className="mt-6 inline-flex min-h-11 items-center px-3 text-[14px] text-[#9CA3AF] underline">
            Quét nhầm lớp? Rời lớp
          </button>
        </div>
      )}

      {current && !votedCurrent && (
        <>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="min-w-0 text-[24px] font-bold leading-tight text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                {awardsMode
                  ? current.parentRoundId
                    ? `Bầu lại: ${plainTitle(current.title)}`
                    : `Bầu chọn: ${current.title}`
                  : current.title}
              </h1>
              <span className={cn('shrink-0 text-[16px] font-semibold tabular-nums', selected.length === maxChoices ? 'text-[#8A6410]' : 'text-[#6B7280]')}>
                {selected.length}/{maxChoices}
              </span>
            </div>
            <p className="mt-1 text-[15px] leading-relaxed text-[#6B7280] dark:text-gray-400">
              {others.length === 1
                ? `Chỉ có 1 ${who} để bầu — chọn nếu bạn thấy ${personBallot ? 'người' : 'team'} đó xuất sắc (không bắt buộc).`
                : maxChoices === 1
                  ? `Chọn 1 ${who} bạn thấy xứng đáng nhất (không bắt buộc).`
                  : `Chọn 1 đến ${maxChoices} ${who} bạn thấy xứng đáng nhất ở ${unit} này (không bắt buộc).`}{' '}
              {awardsMode ? (personBallot ? 'Không tự bầu cho mình; bầu đồng đội được. Người nhiều phiếu nhất nhận giải. ' : 'Đội nhiều phiếu nhất nhận giải. ') : ''}
              Nộp rồi không sửa được.
            </p>
            {awardsMode && current.parentRoundId && (
              <p className="mt-3 rounded-[14px] bg-[#FFF8E7] px-4 py-3 text-[14px] leading-relaxed text-[#8A6410] dark:bg-[#F4B63D]/10 dark:text-[#F4B63D]">
                {others.length + mine.length > 1
                  ? `${joinVi(view.candidates.map((c) => c.label ?? c.team))} đang hoà phiếu — bầu lại để chọn ${personBallot ? 'người' : 'đội'} nhận giải.`
                  : 'Bầu lại giải này.'}
              </p>
            )}
            {personBallot && others.length > 8 && (
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên hoặc team…"
                aria-label="Tìm người trên phiếu"
                className="mt-3 h-12 w-full rounded-[14px] border border-[#E8EBEF] bg-white px-4 text-[16px] text-[#111827] outline-none focus:border-[#F4B63D] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-white"
              />
            )}
            {myTeamOffBallot && (
              <p className="mt-3 rounded-[14px] bg-[#F9FAFB] px-4 py-3 text-[14px] leading-relaxed text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
                {view.me.teamName} không có trên phiếu {unit} này. Bạn vẫn bầu được các team khác.
              </p>
            )}
          </div>
          <div className="space-y-2">
            {mine.map((c) => (
              <div
                key={c.team}
                className="flex min-h-14 items-center justify-between rounded-[16px] border-2 border-dashed border-[#E8EBEF] bg-[#F9FAFB] px-4 text-[16px] text-[#9CA3AF] dark:border-white/[0.08] dark:bg-white/[0.02]"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{c.label ?? c.team}</span>
                <span className="flex shrink-0 items-center gap-1 text-[13px]">
                  <Lock className="h-4 w-4" /> {personBallot ? 'bạn' : 'team bạn'}
                </span>
              </div>
            ))}
            {personBallot && q && matched.length === 0 && (
              <p className="px-1 py-3 text-[14px] text-[#9CA3AF]">Không thấy ai tên “{query.trim()}” trên phiếu.</p>
            )}
            {shownOthers.map((c) => {
              const on = selected.includes(c.team);
              const full = !on && selected.length >= maxChoices;
              return (
                <button
                  key={c.team}
                  type="button"
                  disabled={full}
                  aria-pressed={on}
                  onClick={() => toggle(c.team)}
                  className={cn(
                    'flex min-h-14 w-full items-center justify-between rounded-[16px] border-2 px-4 text-left text-[16px] font-medium transition-colors',
                    on
                      ? 'border-[#F4B63D] bg-[#FFF8E7] text-[#111827] dark:bg-[#F4B63D]/10 dark:text-white'
                      : 'border-[#E8EBEF] bg-white text-[#111827] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-gray-100',
                    full && 'opacity-40',
                  )}
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {c.label ?? c.team}
                    {personBallot && c.teamName && (
                      <span className="block text-[13px] font-normal text-[#6B7280] dark:text-gray-400">{c.teamName}</span>
                    )}
                  </span>
                  {on && <CheckCircle2 className="h-6 w-6 shrink-0 text-[#F4B63D]" />}
                </button>
              );
            })}
          </div>
          {/* Bỏ phiếu trắng: đặt dưới danh sách, cách xa nút Nộp ở đáy màn hình. */}
          <div className="pb-6 pt-4 text-center">
            <button type="button" onClick={() => askConfirm('blank')} className="inline-flex min-h-11 items-center px-3 text-[14px] text-[#6B7280] underline">
              Không muốn bầu {personBallot ? 'ai' : 'team nào'}? Bỏ phiếu trắng
            </button>
          </div>
          <BottomBar>
            {submitError && !submitting && (
              <div role="alert" className="mb-2 flex items-start gap-2 rounded-[12px] bg-[#FEF2F2] px-3 py-2 text-[14px] leading-snug text-[#B91C1C] dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0" /> {submitError}
              </div>
            )}
            <button
              type="button"
              disabled={!selected.length || submitting}
              onClick={() => askConfirm('submit')}
              className={PRIMARY_BTN}
            >
              {submitting && <Loader2 className="h-5 w-5 animate-spin" />}
              {submitting ? 'Đang gửi phiếu…' : selected.length ? `Nộp phiếu (${selected.length} ${who})` : `Chọn ${who} để bầu`}
            </button>
          </BottomBar>
        </>
      )}

      {current && votedCurrent && (
        <div className="rounded-[24px] bg-[#22C55E] px-6 py-10 text-center text-white">
          <CheckCircle2 className="mx-auto h-14 w-14" strokeWidth={2.2} />
          <div className="mt-3 text-[24px] font-bold [overflow-wrap:anywhere]">Đã bầu {awardsMode ? plainTitle(current.title) : current.title}</div>
          <div className="mt-1 text-[16px] text-white/90">
            Bạn vẫn ở trong lớp — giữ trang này mở, {unit} tiếp theo sẽ tự hiện. Kết quả {unit} này hiện khi người tổ chức công bố.
          </div>
          <div className="mx-auto mt-5 max-w-xs rounded-[14px] bg-white/15 px-4 py-3 text-[15px]">
            {currentView?.myChoices.length ? `Bạn đã bầu: ${currentView.myChoices.join(', ')}` : 'Bạn đã bỏ phiếu trắng'}
          </div>
        </div>
      )}

      {left && view.status !== 'ENDED' && (
        <div className={cn(CARD, 'py-8 text-center')}>
          <div className="text-[19px] font-semibold text-[#111827] dark:text-white">Bạn đã rời lớp</div>
          <div className="mt-1 text-[15px] leading-relaxed text-[#6B7280]">
            Phiếu bạn đã nộp vẫn được tính. Bạn không bầu tiếp được — muốn vào lại thì nhờ người tổ chức thêm. Kết quả các{' '}
            {unit} vẫn hiện ở đây khi được công bố.
          </div>
        </div>
      )}

      {view.status === 'VOTING' && !current && !left && (
        <div className={cn(CARD, 'py-8 text-center')}>
          <Hourglass className="mx-auto h-10 w-10 text-[#F4B63D]" />
          <div className="mt-3 text-[19px] font-semibold text-[#111827] [overflow-wrap:anywhere] dark:text-white">
            {awardsAllDone
              ? `Lớp đã bầu xong cả ${view.awards.length} giải`
              : lastRound
                ? awardsMode
                  ? `“${plainTitle(lastRound.title)}” đã chốt phiếu`
                  : `${lastRound.title} đã kết thúc`
                : `Chờ ${unit} bầu`}
          </div>
          <div className="mt-2 flex items-center justify-center gap-2 text-[15px] text-[#6B7280]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#F4B63D]" />{' '}
            {awardsAllDone ? 'Chờ người tổ chức công bố và tổng kết…' : `Chờ người tổ chức mở ${unit} tiếp theo…`}
          </div>
          <div className="mt-1 text-[13px] text-[#9CA3AF]">Giữ trang này mở — phiếu {unit} mới sẽ tự hiện.</div>
        </div>
      )}

      {closedWithoutVoting && (
        <div className={cn(CARD, 'py-8 text-center')}>
          <div className="text-[19px] font-semibold text-[#111827] dark:text-white">Lớp đã kết thúc</div>
          <div className="mt-1 text-[15px] text-[#6B7280]">Người tổ chức đã đóng lớp trước khi bầu — lớp này không có bầu chọn.</div>
        </div>
      )}

      {view.status === 'ENDED' && !closedWithoutVoting && (
        <div className={cn(CARD, 'py-6 text-center')}>
          <div className="text-[19px] font-semibold text-[#111827] dark:text-white">Lớp đã kết thúc</div>
          <div className="mt-1 text-[15px] text-[#6B7280]">
            {awardsMode
              ? `${view.awards.filter((a) => a.status === 'PUBLISHED' && a.winners.length).length} giải đã trao — bảng tổng kết ở bên dưới.`
              : `${view.rounds.length} vòng bầu. ${
                  view.rounds.every((r) => r.results) ? 'Kết quả từng vòng ở bên dưới.' : 'Vòng nào được công bố sẽ hiện kết quả ở bên dưới.'
                }`}
          </div>
        </div>
      )}

      {awardsMode && view.awards.some((a) => a.status !== 'PENDING') && (
        <div className={CARD}>
          <h2 className="mb-3 flex items-center gap-2 text-[18px] font-bold text-[#111827] dark:text-white">
            <Trophy className="h-5 w-5 shrink-0 text-[#F4B63D]" />
            {view.status === 'ENDED' ? 'Tổng kết các giải' : 'Các giải'}
          </h2>
          <ul className="space-y-2">
            {view.awards.map((a) => {
              // BE tính sẵn (giải cá nhân: chính mình; giải đội: team mình). BE cũ chưa có → so theo team.
              const mineWon = a.mineWon ?? (!!view.me.teamName && a.winners.includes(view.me.teamName));
              return (
                <li
                  key={a.id}
                  className={cn(
                    'rounded-[14px] border px-4 py-3',
                    mineWon ? 'border-[#F4B63D] bg-[#FFF8E7] dark:bg-[#F4B63D]/10' : 'border-[#E8EBEF] dark:border-white/[0.07]',
                  )}
                >
                  <div className="text-[13px] font-medium text-[#8A6410] [overflow-wrap:anywhere] dark:text-[#F4B63D]">{a.title}</div>
                  <div className="mt-0.5 text-[16px] font-semibold text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                    {a.status === 'PUBLISHED'
                      ? a.winners.length
                        ? `🏆 ${a.winners.join(' & ')}${mineWon ? (a.target === 'PERSON' ? ' — bạn!' : ' — team bạn!') : ''}`
                        : 'Không trao giải này'
                      : a.status === 'NOT_AWARDED'
                        ? 'Không trao giải này'
                        : a.status === 'OPEN'
                          ? a.revoteTeams.length
                            ? `Đang bầu lại: ${a.revoteTeams.join(' · ')}`
                            : 'Đang bầu'
                          : a.status === 'WAITING'
                            ? 'Đã chốt phiếu — chờ công bố'
                            : view.status === 'ENDED'
                              ? 'Không bầu (lớp kết thúc sớm)'
                              : 'Chưa bầu'}
                  </div>
                  {a.status !== 'PENDING' && (
                    <div className="mt-0.5 text-[12px] text-[#9CA3AF]">
                      {a.status === 'OPEN'
                        ? a.myVoted
                          ? 'Bạn đã bầu — chờ chốt phiếu'
                          : left
                            ? 'Bạn đã rời lớp'
                            : 'Bạn chưa bầu — chọn ở phía trên'
                        : a.myVoted
                          ? (() => {
                              // Lượt bầu gần nhất mình đã nộp của giải này (giải gốc hoặc bầu lại): trống = phiếu trắng.
                              const mine = view.rounds.filter((r) => (r.id === a.id || r.parentRoundId === a.id) && r.myVoted).pop();
                              return mine && mine.myChoices.length === 0 ? 'Bạn bỏ phiếu trắng' : 'Bạn đã bầu giải này';
                            })()
                          : 'Bạn không bầu giải này'}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!awardsMode && endedRounds.length > 0 && (
        <div className="space-y-3">
          {endedRounds.map((r) => (
            <div key={r.id} className={CARD}>
              <h2 className="flex items-center gap-2 text-[18px] font-bold text-[#111827] [overflow-wrap:anywhere] dark:text-white">
                <Trophy className="h-5 w-5 shrink-0 text-[#F4B63D]" /> Kết quả {r.title}
              </h2>
              <p className="mt-1 text-[13px] text-[#9CA3AF]">
                {r.myVoted
                  ? r.myChoices.length
                    ? `Bạn đã bầu: ${r.myChoices.join(', ')}`
                    : 'Bạn đã bỏ phiếu trắng'
                  : 'Bạn không nộp phiếu ở vòng này'}
              </p>
              {!r.results ? (
                <div className="mt-3 flex items-center gap-2 rounded-[12px] bg-[#F9FAFB] px-3 py-2.5 text-[14px] text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
                  <Hourglass className="h-4 w-4 text-[#F4B63D]" /> Chờ người tổ chức công bố kết quả vòng này
                </div>
              ) : (
                <div className="mt-3">
                  {r.results.length > 0 && !r.results.some((x) => x.prize) && (
                    <p className="mb-3 rounded-[12px] bg-[#F9FAFB] px-3 py-2 text-[14px] text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
                      Không team nào nhận được phiếu (mọi người bỏ phiếu trắng) nên vòng này không có giải.
                    </p>
                  )}
                  <ResultsTable rows={r.results} showVotes={false} highlightTeam={view.me.teamName} />
                </div>
              )}
            </div>
          ))}
          <LateAddsNote items={view.lateAdds} />
        </div>
      )}

      {(view.status === 'ENDED' || left) && (
        <div className="space-y-3 pt-2 text-center">
          <Link
            href={LIST_PATH}
            className="flex h-14 w-full items-center justify-center rounded-[16px] border border-[#D6DAE1] bg-white text-[17px] font-semibold text-[#111827] dark:border-white/[0.09] dark:bg-white/[0.03] dark:text-gray-100"
          >
            Về danh sách lớp
          </Link>
          <p className="text-[14px] text-[#9CA3AF]">Muốn vào lớp khác? Quét mã QR của lớp đó.</p>
        </div>
      )}

      <ConfirmDialog
        open={confirm !== null}
        danger={confirm === 'leave' || confirm === 'blank'}
        title={confirm === 'leave' ? 'Rời lớp này?' : confirm === 'blank' ? 'Bỏ phiếu trắng?' : 'Nộp phiếu?'}
        description={
          confirm === 'leave'
            ? view.status === 'VOTING'
              ? `Bạn sẽ không bầu được các ${unit} sau nữa — QR đã đóng, chỉ người tổ chức thêm lại được (tính vào 3 lượt thêm muộn). Phiếu đã nộp ở các ${unit} trước vẫn được tính.`
              : 'Bạn sẽ ra khỏi danh sách lớp. Muốn vào lại thì quét lại QR khi lớp còn điểm danh.'
            : confirm === 'blank'
              ? selected.length
                ? `Bạn đang chọn ${selected.length} ${who} (${selected.map(labelOf).join(', ')}) — các lựa chọn này sẽ BỊ BỎ. Bạn không bầu ${personBallot ? 'ai' : 'team nào'} ở ${unit} này và không sửa lại được.`
                : `Bạn không bầu ${personBallot ? 'ai' : 'team nào'} ở ${unit} này. Nộp rồi không sửa được.`
              : `${current ? (awardsMode ? plainTitle(current.title) : current.title) : `${unit} này`}: bạn bầu cho ${selected.map(labelOf).join(', ')}. Nộp rồi không sửa được.`
        }
        confirmLabel={confirm === 'leave' ? 'Rời lớp' : confirm === 'blank' ? 'Nộp phiếu trắng' : 'Nộp phiếu'}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
