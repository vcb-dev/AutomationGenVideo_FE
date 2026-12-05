'use client';

import { ReactNode, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Check, Loader2, Search, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addAttendee, openRound, searchPeople, setCoHosts, voteApiError } from '@/lib/vote-class/api';
import type { VoteAttendee, VoteHostAward, VoteHostView, VotePersonResult } from '@/types/vote-class';
import { ActionButton } from '@/components/lucky-spin/ActionButton';
import { fieldLabelClass, inputClass, selectClass } from '@/components/lucky-spin/styles';

/** Khung hộp thoại chung — trên điện thoại thành tấm trượt từ đáy lên. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[1100] flex items-end justify-center bg-[#111827]/50 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[22px] border border-[#E8EBEF] bg-white p-6 shadow-[0_24px_48px_rgba(17,24,39,0.18)] sm:rounded-[22px] dark:border-white/[0.08] dark:bg-[#141821]">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h3 className="text-[19px] font-semibold text-[#111827] dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1 text-[#9CA3AF] hover:text-[#111827] dark:hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Ô tìm người (≥2 ký tự, chờ 300ms sau khi ngừng gõ). */
function usePeopleSearch(classId: string, kind: 'host' | 'attendee') {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<VotePersonResult[]>([]);
  const [teamOptions, setTeamOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setPeople([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchPeople(classId, term, kind, ctrl.signal);
        setPeople(res.people);
        setTeamOptions(res.teamOptions);
      } catch (err) {
        if (!ctrl.signal.aborted) toast.error(voteApiError(err, 'Không tìm được'));
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, classId, kind]);

  return { q, setQ, people, teamOptions, loading };
}

function SearchBox({ value, onChange, loading }: { value: string; onChange: (v: string) => void; loading: boolean }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Gõ tên hoặc phần đầu email (ít nhất 2 ký tự)"
        className={cn(inputClass, 'pl-10')}
      />
      {loading && <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#9CA3AF]" />}
    </div>
  );
}

/**
 * "+ Thêm người": người đến muộn sau khi đã đóng QR, hoặc quên điện thoại.
 * Đang bầu: tối đa 3 người, team của họ không được thêm lên phiếu — báo trước khi bấm thêm.
 */
export function AddPersonDialog({
  view,
  onClose,
  onAdded,
}: {
  view: VoteHostView;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { q, setQ, people, teamOptions, loading } = usePeopleSearch(view.id, 'attendee');
  const [picked, setPicked] = useState<VotePersonResult | null>(null);
  const [team, setTeam] = useState('');
  const [saving, setSaving] = useState(false);
  const voting = view.status === 'VOTING';

  const choices = picked ? (picked.teams.length ? picked.teams : teamOptions) : [];
  const needsChoice = !!picked && picked.teams.length !== 1;
  const finalTeam = picked ? (picked.teams.length === 1 ? picked.teams[0] : team) : '';
  // Chỉ cảnh báo khi đang có vòng mở (giữa hai vòng thì vòng sau người tổ chức chọn lại team).
  const openRoundNow = view.rounds.find((r) => r.id === view.openRoundId) ?? null;
  // Giải cá nhân đang mở: danh sách người trên phiếu đã chụp lúc mở bầu — người thêm muộn không có tên trên phiếu đó.
  const personOpen = openRoundNow?.target === 'PERSON';
  const openTeams = openRoundNow && !personOpen ? openRoundNow.candidateTeams : null;
  const offBallot =
    !!openTeams && !!finalTeam && !openTeams.some((t) => t.toLowerCase() === finalTeam.toLowerCase());

  const pick = (p: VotePersonResult) => {
    setPicked(p);
    setTeam(p.teams.length === 1 ? p.teams[0] : '');
  };

  const submit = async () => {
    if (!picked || !finalTeam) return;
    setSaving(true);
    try {
      await addAttendee(view.id, picked.id, needsChoice ? finalTeam : undefined);
      toast.success(`Đã thêm ${picked.fullName}`);
      onAdded();
      onClose();
    } catch (err) {
      toast.error(voteApiError(err, 'Không thêm được'));
      setSaving(false);
    }
  };

  return (
    <Sheet title="Thêm người vào lớp" onClose={onClose}>
      {voting && (
        <p className="mb-4 rounded-[12px] bg-[#FFF8E7] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#8A6410] dark:bg-[#F4B63D]/10 dark:text-[#F4B63D]">
          Đã khoá điểm danh: còn <b>{view.lateAddsLeft ?? 0}/3</b> lượt thêm muộn cho cả buổi. Tên người thêm muộn sẽ hiện
          công khai trên kết quả.
        </p>
      )}

      {!picked ? (
        <>
          <SearchBox value={q} onChange={setQ} loading={loading} />
          <ul className="mt-3 space-y-1.5">
            {people.map((p) => {
              const blocked = p.inClass || p.isHost;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={blocked}
                    onClick={() => pick(p)}
                    className="flex w-full items-center gap-3 rounded-[12px] border border-[#E8EBEF] px-3.5 py-3 text-left transition-colors hover:border-[#F4B63D] disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.07]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium text-[#111827] dark:text-white">{p.fullName}</div>
                      <div className="truncate text-[13px] text-[#6B7280] dark:text-gray-400">
                        {p.email} · {p.teams.length ? p.teams.join(', ') : 'chưa có team'}
                      </div>
                    </div>
                    {p.inClass && <span className="text-[12px] text-[#6B7280]">đã trong lớp</span>}
                    {p.isHost && <span className="text-[12px] text-[#6B7280]">người tổ chức</span>}
                  </button>
                </li>
              );
            })}
            {q.trim().length >= 2 && !loading && people.length === 0 && (
              <li className="py-6 text-center text-[14px] text-[#9CA3AF]">Không tìm thấy ai</li>
            )}
          </ul>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-[12px] bg-[#F9FAFB] px-3.5 py-3 dark:bg-white/[0.03]">
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-[#111827] dark:text-white">{picked.fullName}</div>
              <div className="truncate text-[13px] text-[#6B7280]">
                {picked.email} · {picked.teams.length ? picked.teams.join(', ') : 'chưa có team'}
              </div>
            </div>
            <button type="button" onClick={() => setPicked(null)} className="text-[13px] font-medium text-[#8A6410] hover:underline dark:text-[#F4B63D]">
              Đổi người
            </button>
          </div>

          {needsChoice && (
            <div>
              <label className={fieldLabelClass}>
                {picked.teams.length > 1 ? 'Người này thuộc nhiều team — đại diện team nào?' : 'Tài khoản chưa có team — chọn team'}
              </label>
              <select value={team} onChange={(e) => setTeam(e.target.value)} className={selectClass}>
                <option value="">— Chọn team —</option>
                {choices.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          {offBallot && (
            <p className="flex gap-2 rounded-[12px] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F4B63D]" />
              “{finalTeam}” không có trên phiếu {view.mode === 'AWARDS' ? 'giải' : 'vòng'} đang mở — người này vẫn bầu được các team khác;{' '}
              {view.mode === 'AWARDS' ? 'giải đội sau' : 'vòng sau'} bạn chọn lại team.
            </p>
          )}
          {personOpen && picked && (
            <p className="flex gap-2 rounded-[12px] bg-[#F9FAFB] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#6B7280] dark:bg-white/[0.03] dark:text-gray-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F4B63D]" />
              Giải cá nhân đang mở: {picked.fullName} vẫn bầu được, nhưng không có tên trên phiếu giải này (danh sách chụp lúc mở
              bầu). Các giải cá nhân sau sẽ có tên.
            </p>
          )}

          <ActionButton
            className="w-full"
            disabled={!finalTeam || saving || (voting && (view.lateAddsLeft ?? 0) <= 0)}
            onClick={submit}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Thêm {picked.fullName}
            {finalTeam ? ` (${finalTeam})` : ''}
          </ActionButton>
        </div>
      )}
    </Sheet>
  );
}

/** Đồng tổ chức (≤5 Admin/Manager/Leader) — điều khiển lớp như người tạo. Chỉ người tạo lớp đổi được. */
export function CoHostsDialog({ view, onClose, onSaved }: { view: VoteHostView; onClose: () => void; onSaved: () => void }) {
  const { q, setQ, people, loading } = usePeopleSearch(view.id, 'host');
  const [list, setList] = useState(view.coHosts);
  const [saving, setSaving] = useState(false);
  const ids = useMemo(() => new Set(list.map((c) => c.id)), [list]);

  // Lưu ngay khi thêm/bỏ — bản trước phải bấm "Lưu" riêng, người dùng hay quên.
  const save = async (next: typeof list, message: string) => {
    setSaving(true);
    try {
      await setCoHosts(view.id, next.map((c) => c.id));
      setList(next);
      toast.success(message);
      onSaved();
    } catch (err) {
      toast.error(voteApiError(err, 'Không lưu được'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet title="Đồng tổ chức" onClose={onClose}>
      <p className="mb-4 text-[13px] leading-relaxed text-[#6B7280] dark:text-gray-400">
        Đồng tổ chức mở/đóng QR, thêm người, kết thúc lớp và công bố như bạn — hữu ích khi 2 người cùng dạy hoặc bạn
        bận đột xuất. Tối đa 5 người, phải là Admin/Manager/Leader.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        {list.length === 0 && <span className="text-[14px] text-[#9CA3AF]">Chưa có đồng tổ chức.</span>}
        {list.map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8E7] py-1.5 pl-3 pr-1.5 text-[14px] text-[#8A6410] dark:bg-[#F4B63D]/12 dark:text-[#F4B63D]">
            {c.fullName}
            <button
              type="button"
              disabled={saving}
              onClick={() => save(list.filter((x) => x.id !== c.id), `Đã bỏ ${c.fullName}`)}
              aria-label={`Bỏ ${c.fullName}`}
              className="rounded-full p-0.5 hover:bg-[#F4B63D]/25"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>
      {list.length < 5 && (
        <>
          <SearchBox value={q} onChange={setQ} loading={loading} />
          <ul className="mt-2 space-y-1">
            {people
              .filter((p) => !ids.has(p.id) && !p.isHost)
              .map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={p.inClass || saving}
                    onClick={() => {
                      setQ('');
                      save([...list, { id: p.id, fullName: p.fullName }], `Đã thêm ${p.fullName} làm đồng tổ chức`);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left text-[14px] hover:bg-[#F9FAFB] disabled:opacity-50 dark:hover:bg-white/[0.04]"
                  >
                    <span className="min-w-0 text-[#111827] dark:text-white">
                      {p.fullName}
                      <span className="block truncate text-[12px] text-[#9CA3AF]">
                        {p.email}
                        {p.teams.length ? ` · ${p.teams.join(', ')}` : ''}
                      </span>
                    </span>
                    {p.inClass ? <span className="text-[12px] text-[#9CA3AF]">đã điểm danh</span> : <span className="text-[13px] font-medium text-[#8A6410] dark:text-[#F4B63D]">Thêm</span>}
                  </button>
                </li>
              ))}
            {q.trim().length >= 2 && !loading && people.filter((p) => !ids.has(p.id) && !p.isHost).length === 0 && (
              <li className="py-5 text-center text-[14px] leading-relaxed text-[#9CA3AF]">
                {people.length
                  ? 'Người tìm được đều đã là người tổ chức lớp này.'
                  : 'Không tìm thấy ai. Chỉ Admin/Manager/Leader làm đồng tổ chức được.'}
              </li>
            )}
          </ul>
        </>
      )}
      <ActionButton variant="secondary" className="mt-5 w-full" onClick={onClose}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Xong
      </ActionButton>
    </Sheet>
  );
}

/**
 * Mở vòng bầu: đặt tên vòng (bỏ trống = "Vòng N") và chọn team trên phiếu — mặc định mọi team có mặt,
 * bỏ tick những team không thi ở vòng này (vd vòng chỉ dành cho các team vừa thuyết trình).
 */
export function OpenRoundDialog({
  view,
  number,
  award = null,
  onClose,
  onOpened,
}: {
  view: VoteHostView;
  number: number;
  /** Trao giải: giải đặt sẵn sẽ mở bầu (tên điền sẵn, sửa được). */
  award?: VoteHostAward | null;
  onClose: () => void;
  onOpened: (title: string) => void;
}) {
  const [title, setTitle] = useState(award?.title ?? '');
  const [teams, setTeams] = useState<string[]>(view.presentTeams);
  const [saving, setSaving] = useState(false);
  const fromCheckin = view.status === 'CHECKIN';
  // Giải cá nhân: phiếu là mọi người đang có mặt — không chọn team trên phiếu.
  const person = award?.target === 'PERSON';
  const tooFew = person ? view.progress.attended < 2 : teams.length < 2;
  const unit = award ? 'giải' : 'vòng';

  const toggle = (t: string) => setTeams((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const submit = async () => {
    setSaving(true);
    try {
      const { data } = await openRound(view.id, { roundId: award?.id, title: title.trim() || undefined, teams: person ? undefined : teams });
      onOpened(data.title);
    } catch (err) {
      const msg = voteApiError(err, `Chưa mở được ${unit}`);
      setSaving(false);
      // Người tổ chức khác vừa mở bầu trước (BE báo "tải lại trang"): đóng hộp, báo nhẹ — không toast đỏ.
      if (/tải lại trang/i.test(msg)) {
        toast('Người tổ chức khác vừa mở bầu — màn hình đã cập nhật');
        onClose();
      } else toast.error(msg);
    }
  };

  return (
    <Sheet title={award ? `Mở bầu: ${award.title}` : `Mở vòng ${number}`} onClose={onClose}>
      {fromCheckin && (
        <p className="mb-4 rounded-[12px] bg-[#FFF8E7] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#8A6410] dark:bg-[#F4B63D]/10 dark:text-[#F4B63D]">
          Mở bầu lượt đầu sẽ khoá danh sách {view.progress.attended} người — không ai tự quét QR vào được nữa (người đến muộn
          do bạn thêm tay). Các lượt sau học viên không phải quét lại.
        </p>
      )}
      <label className={fieldLabelClass}>{award ? 'Tên giải' : 'Tên vòng'}</label>
      <input
        autoFocus
        value={title}
        maxLength={100}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={award ? award.title : `Vòng ${number} (vd: Thuyết trình nhóm)`}
        className={cn(inputClass, award && '!h-12 !text-[16px] font-medium')}
      />

      {person ? (
        <p
          className={cn(
            'mt-5 rounded-[12px] px-3.5 py-3 text-[14px] leading-relaxed',
            tooFew ? 'bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#EF4444]/10 dark:text-[#FCA5A5]' : 'bg-[#F9FAFB] text-[#374151] dark:bg-white/[0.03] dark:text-gray-300',
          )}
        >
          {tooFew
            ? 'Cần ít nhất 2 người có mặt mới bầu giải cá nhân được.'
            : `Giải cá nhân: cả ${view.progress.attended} người đang có mặt lên phiếu. Mỗi người chọn 1–3 người, không tự bầu mình (bầu đồng đội được).`}
        </p>
      ) : (
      <>
      <div className="mt-5 flex items-baseline justify-between">
        <label className={fieldLabelClass}>Team trên phiếu ({teams.length}/{view.presentTeams.length})</label>
        <button
          type="button"
          onClick={() => setTeams(teams.length === view.presentTeams.length ? [] : view.presentTeams)}
          className="text-[13px] font-medium text-[#8A6410] hover:underline dark:text-[#F4B63D]"
        >
          {teams.length === view.presentTeams.length ? 'Bỏ chọn hết' : 'Chọn hết'}
        </button>
      </div>
      <div className="mt-1 max-h-[40vh] space-y-1.5 overflow-y-auto">
        {view.presentTeams.map((t) => {
          const on = teams.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(t)}
              className={cn(
                'flex min-h-11 w-full items-center justify-between rounded-[12px] border px-3.5 text-left text-[15px] transition-colors',
                on
                  ? 'border-[#F4B63D] bg-[#FFF8E7] text-[#111827] dark:bg-[#F4B63D]/10 dark:text-white'
                  : 'border-[#E8EBEF] text-[#6B7280] dark:border-white/[0.07] dark:text-gray-400',
              )}
            >
              {t}
              {on && <Check className="h-4 w-4 text-[#F4B63D]" />}
            </button>
          );
        })}
      </div>
      <p className={cn('mt-2 text-[13px]', tooFew ? 'text-[#B91C1C] dark:text-[#FCA5A5]' : 'text-[#9CA3AF]')}>
        {tooFew
          ? view.presentTeams.length < 2
            ? `Lớp chỉ còn người của ${view.presentTeams.length} team — giải đội cần ít nhất 2 team có mặt. Thêm người đến muộn của team khác, hoặc kết thúc lớp.`
            : 'Chọn ít nhất 2 team.'
          : `Bỏ tick team không thi ở ${unit} này. Mỗi người vẫn không bầu được team mình.`}
      </p>
      </>
      )}

      <ActionButton className="mt-5 w-full" disabled={saving || tooFew} onClick={submit}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />}{' '}
        {award ? `Mở bầu: ${title.trim() || award.title}` : `Mở ${title.trim() || `vòng ${number}`}`}
      </ActionButton>
    </Sheet>
  );
}

/** Bấm vào tên một người: xác nhận/đổi team, xoá khỏi danh sách. */
export function PersonDialog({
  view,
  attendee,
  onClose,
  onChangeTeam,
  onRemove,
}: {
  view: VoteHostView;
  attendee: VoteAttendee;
  onClose: () => void;
  onChangeTeam: (team: string) => void;
  onRemove: () => void;
}) {
  const checkin = view.status === 'CHECKIN';
  const choices = attendee.selfDeclared ? view.teamOptions : attendee.teamChoices ?? [];
  const canChangeTeam = view.canManage && checkin && (attendee.selfDeclared || choices.length > 1);
  const canRemove = view.canManage && (checkin || (view.status === 'VOTING' && attendee.addedByHost));
  const [team, setTeam] = useState(attendee.teamName ?? '');

  return (
    <Sheet title={attendee.fullName} onClose={onClose}>
      <div className="mb-5 space-y-1 text-[14px] text-[#6B7280] dark:text-gray-400">
        <div>
          Team: <b className="text-[#111827] dark:text-white">{attendee.teamName ?? 'chưa có'}</b>
        </div>
        {attendee.selfDeclared && <div className="text-[#8A6410] dark:text-[#F4B63D]">Tự chọn team vì tài khoản chưa có team — cần xác nhận.</div>}
        {attendee.addedByHost && <div>{attendee.addedLate ? 'Thêm muộn (sau khi bắt đầu bầu)' : 'Người tổ chức thêm tay'}</div>}
      </div>

      {canChangeTeam && (
        <div className="mb-5">
          <label className={fieldLabelClass}>{attendee.selfDeclared ? 'Xác nhận team' : 'Đại diện team'}</label>
          <div className="flex gap-2">
            <select value={team} onChange={(e) => setTeam(e.target.value)} className={selectClass}>
              {!choices.includes(team) && team && <option value={team}>{team}</option>}
              {choices.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <ActionButton className="shrink-0" disabled={!team} onClick={() => onChangeTeam(team)}>
              <Check className="h-4 w-4" /> {attendee.selfDeclared ? 'Xác nhận' : 'Lưu'}
            </ActionButton>
          </div>
        </div>
      )}

      {canRemove ? (
        <button
          type="button"
          onClick={onRemove}
          // Tách xa nút Xác nhận (người tổ chức sợ bấm nhầm) bằng khoảng cách + đường kẻ.
          className={cn(
            'flex w-full items-center justify-center gap-2 rounded-[14px] border border-[#EF4444]/30 py-3 text-[15px] font-medium text-[#DC2626] hover:bg-[#EF4444]/[0.06]',
            canChangeTeam && 'mt-8',
          )}
        >
          <Trash2 className="h-4 w-4" /> Xoá khỏi danh sách
        </button>
      ) : (
        !canChangeTeam && (
          <p className="text-[13px] text-[#9CA3AF]">
            {view.canManage ? 'Danh sách đã khoá sau khi bắt đầu bầu.' : 'Bạn đang ở chế độ chỉ xem.'}
          </p>
        )
      )}
    </Sheet>
  );
}
