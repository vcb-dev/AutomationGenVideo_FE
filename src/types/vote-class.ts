/** Kiểu dữ liệu "Bình chọn trong lớp" — khớp response của BE /vote-classes. */

export type VoteClassStatus = 'CHECKIN' | 'VOTING' | 'ENDED';

/** RANKED = xếp hạng Nhất–Nhì–Ba mỗi vòng; AWARDS = trao giải theo hạng mục (mỗi giải một vòng, chỉ trao đội thắng). */
export type VoteClassMode = 'RANKED' | 'AWARDS';

/**
 * Trạng thái một giải (góc người tổ chức): PENDING chưa mở · OPEN đang bầu (giải gốc hoặc bầu lại) · TIE hoà phiếu,
 * chờ người tổ chức chọn · NO_VOTES không ai nhận phiếu · AWARDED đã trao · NOT_AWARDED chọn không trao.
 */
export type VoteAwardStatus = 'PENDING' | 'OPEN' | 'TIE' | 'NO_VOTES' | 'AWARDED' | 'NOT_AWARDED' | 'WAITING';
// WAITING: chỉ người chỉ xem (MANAGER lớp người khác) nhận — giải đã chốt mà chưa công bố (không lộ hoà / đội thắng).

/** Giải bầu cho đội (TEAM) hay cho một người trong lớp (PERSON). */
export type VoteAwardTarget = 'TEAM' | 'PERSON';

export interface VoteHostAward {
  id: string;
  number: number;
  title: string;
  /** Giải đội / giải cá nhân (dữ liệu cũ không có → TEAM). */
  target?: VoteAwardTarget;
  status: VoteAwardStatus;
  /** Hoà phiếu: các đội hoà (chỉ người tổ chức thấy). */
  tieTeams: string[];
  winners: string[];
  publishedAt: string | null;
  /** Vòng đang bầu của giải (giải gốc hoặc vòng bầu lại). */
  openRoundId: string | null;
  /** Các vòng đã mở của giải theo thứ tự (giải gốc + bầu lại) — số phiếu ở `rounds`. */
  roundIds: string[];
}

/** Góc học viên: PENDING chưa bầu · OPEN đang bầu · WAITING đã chốt, chờ công bố · PUBLISHED đã công bố. */
export interface VoteMyAward {
  id: string;
  number: number;
  title: string;
  target?: VoteAwardTarget;
  status: 'PENDING' | 'OPEN' | 'WAITING' | 'PUBLISHED' | 'NOT_AWARDED';
  winners: string[];
  /** Đã công bố và mình (giải cá nhân) / team mình (giải đội) nhận giải. */
  mineWon?: boolean;
  /** Đang bầu: đã bầu vòng đang mở chưa (bầu lại thì tính vòng bầu lại). */
  myVoted: boolean;
  /** Đang bầu lại: các đội đang hoà trên phiếu bầu lại. */
  revoteTeams: string[];
}

export type ResolveAwardAction = 'CO_WINNERS' | 'REVOTE' | 'SKIP';

export interface VoteClassListItem {
  id: string;
  title: string;
  status: VoteClassStatus;
  ownerName: string;
  createdAt: string;
  endedAt: string | null;
  attendeeCount: number;
  /** Mình điều khiển được lớp này (người tạo / đồng tổ chức / ADMIN). */
  canManage: boolean;
  mode: VoteClassMode;
  /** Số vòng đã mở. */
  roundCount: number;
  /** Trao giải: số giải / số giải đã trao. */
  awardCount: number;
  awardsDone: number;
  /** Số giải thật sự trao cho đội (không tính "không trao"). */
  awardsGiven: number;
  /** Vòng đang mở; null = chưa mở vòng / đang nghỉ giữa các vòng / đã kết thúc. */
  openRound: { number: number; title: string } | null;
  /** Đã kết thúc khi chưa từng mở vòng nào (đóng lớp không bầu — không có kết quả). */
  withoutVoting: boolean;
  /** Mọi vòng đã kết thúc đều đã công bố. */
  published: boolean;
  /** Mình đã bầu vòng đang mở chưa: null = mình không điểm danh lớp này / không có vòng mở. */
  myVoted: boolean | null;
  /** Mình đã tự rời lớp này (không bầu được nữa, vẫn xem kết quả). */
  myLeft?: boolean;
  /** Trao giải: có giải vừa chốt đang hoà / không có phiếu — chờ người tổ chức xử lý. */
  needsDecision?: boolean;
}

/** Một vòng bầu trong lớp — mỗi vòng có team trên phiếu, phiếu và giải riêng. */
export interface VoteRoundSummary {
  id: string;
  number: number;
  title: string;
  /** Giải đội / giải cá nhân (lớp xếp hạng: TEAM). */
  target?: VoteAwardTarget;
  /** Ứng viên trên phiếu, dạng chữ để hiện (giải cá nhân: "Tên (Team)"). */
  candidateTeams: string[];
  openedAt: string | null;
  /** null = đang mở. */
  endedAt: string | null;
  publishedAt: string | null;
  /** Trao giải: vòng bầu lại của giải nào (null = chính giải / lớp xếp hạng). */
  parentRoundId: string | null;
}

export interface VoteClassList {
  /** Lớp mình tạo hoặc là đồng tổ chức. */
  hosted: VoteClassListItem[];
  attended: VoteClassListItem[];
  /** Mọi lớp — chỉ ADMIN/MANAGER có (rỗng với người khác). */
  all: VoteClassListItem[];
}

interface VoteClassSummary {
  id: string;
  title: string;
  status: VoteClassStatus;
  ownerName: string;
  prizeNames: string[];
  candidateTeams: string[];
  createdAt: string;
  votingAt: string | null;
  endedAt: string | null;
  /** Người tổ chức đã công bố kết quả cho học viên. */
  publishedAt: string | null;
}

export interface VoteResultRow {
  team: string;
  /** Chỉ có ở màn người tổ chức. */
  votes?: number;
  rank: number;
  prize: string | null;
  tied: boolean;
}

export interface VoteProgress {
  attended: number;
  voted: number;
}

/** "Thêm muộn: Lan (thêm bởi Leader A)" — công khai trên kết quả. */
export interface VoteLateAdd {
  fullName: string;
  addedBy: string;
  /** Lúc được thêm — chỉ ghi "Thêm muộn" ở các vòng người này đã có mặt. */
  addedAt: string;
}

export interface VoteAttendee {
  id: string;
  fullName: string;
  teamName: string | null;
  /** Team đổi được: null = tự khai (chọn trong teamOptions); mảng = các team của tài khoản. */
  teamChoices: string[] | null;
  selfDeclared: boolean;
  edited: boolean;
  /** Người tổ chức thêm tay (đến muộn / không có điện thoại). */
  addedByHost: boolean;
  /** Thêm tay SAU khi đã mở bầu — tính vào giới hạn 3 người. */
  addedLate: boolean;
  /** null khi đang bầu: không ai được biết ai đã/chưa bầu, chỉ tổng số. */
  voted: boolean | null;
  checkedInAt: string;
}

export interface VoteCoHost {
  id: string;
  fullName: string;
}

export interface VoteHostView extends VoteClassSummary {
  mode: VoteClassMode;
  /** Trao giải: các giải theo thứ tự (rỗng ở lớp xếp hạng). */
  awards: VoteHostAward[];
  /** false = MANAGER xem lớp của người khác: chỉ xem, không có QR, không có nút điều khiển. */
  canManage: boolean;
  canEditCoHosts: boolean;
  coHosts: VoteCoHost[];
  qrToken: string | null;
  attendees: VoteAttendee[];
  progress: VoteProgress;
  lateAdds: VoteLateAdd[];
  /** Còn thêm muộn được mấy người (chỉ có khi đang bầu). */
  lateAddsLeft: number | null;
  /** Danh sách team để xác nhận team người tự khai — rỗng khi không cần. */
  teamOptions: string[];
  /** Team chọn được cho vòng mới (team của người đang có mặt). */
  presentTeams: string[];
  /** Mọi vòng theo thứ tự; `results` null khi vòng chưa kết thúc / người chỉ xem chưa được thấy. */
  /** `attended`: số người có mặt lúc vòng diễn ra (thêm muộn sau đó không đổi số của vòng cũ). */
  rounds: Array<VoteRoundSummary & { voted: number; attended: number; results: VoteResultRow[] | null }>;
  /** Vòng đang mở (null = chưa mở / nghỉ giữa vòng / đã kết thúc). */
  openRoundId: string | null;
  /** Kết quả vòng gần nhất. */
  results: VoteResultRow[] | null;
}

/**
 * Vì sao không vào được: HOST = mình là người tổ chức lớp này; CLOSED = đã đóng QR (đến muộn → nhờ
 * người tổ chức thêm); BAD_TOKEN = mã QR cũ; BUSY = đang ở một lớp khác chưa bầu.
 */
export type JoinBlockReason = 'HOST' | 'CLOSED' | 'REMOVED' | 'BAD_TOKEN' | 'BUSY' | null;

export interface VoteJoinInfo extends VoteClassSummary {
  joined: boolean;
  canJoin: boolean;
  reason: JoinBlockReason;
  /** Bị người tổ chức xoá khỏi lớp (chưa được thêm lại). */
  removed: boolean;
  /** Lớp đã đóng QR mà đang bầu: còn bao nhiêu chỗ thêm muộn (0 = không còn chỗ). */
  lateAddsLeft: number;
  busyIn: { id: string; title: string; ownerName: string } | null;
  myTeams: string[];
  needsTeam: boolean;
  needsTeamChoice: boolean;
  teamOptions: string[];
}

export interface VotePersonResult {
  id: string;
  fullName: string;
  /** Đã che: "t***@vcbi.vn". */
  email: string;
  /** Team của tài khoản (chỉ có khi tìm người đến muộn). Rỗng = chưa có team; >1 = phải chọn team. */
  teams: string[];
  inClass: boolean;
  isHost: boolean;
}

export interface VotePeopleSearch {
  people: VotePersonResult[];
  /** Danh sách team để chọn cho người chưa có team. */
  teamOptions: string[];
}

export interface VoteMyView extends VoteClassSummary {
  mode: VoteClassMode;
  /** Trao giải: các giải (đội thắng chỉ có sau khi công bố). */
  awards: VoteMyAward[];
  me: {
    teamName: string | null;
    blockedTeams: string[];
    /** Đã nộp phiếu ở vòng gần nhất. */
    votedAt: string | null;
    /** Tự chọn team, đang chờ người tổ chức xác nhận. */
    teamPending: boolean;
    /** Đã tự rời lớp: chỉ còn xem lịch sử/kết quả. */
    left: boolean;
  };
  /** Vòng đang mở để bầu; null = chưa mở / nghỉ giữa các vòng / lớp đã kết thúc. */
  currentRound: VoteRoundSummary | null;
  /**
   * Ứng viên trên phiếu vòng gần nhất. `team` = giá trị gửi khi nộp phiếu (giải cá nhân: mã người),
   * `label` = chữ hiện, `teamName` = team của người đó (giải cá nhân); `isMine` = team mình / chính mình.
   */
  candidates: Array<{ team: string; label?: string; teamName?: string | null; isMine: boolean }>;
  /** Lựa chọn của mình ở vòng gần nhất. */
  myChoices: string[];
  progress: VoteProgress;
  /** Mọi vòng; `results` chỉ có khi vòng đó đã được công bố (thứ hạng, không số phiếu). */
  rounds: Array<VoteRoundSummary & { myVoted: boolean; myChoices: string[]; results: VoteResultRow[] | null }>;
  lateAdds: VoteLateAdd[];
  /** Kết quả vòng gần nhất — null tới khi vòng đó được công bố. */
  results: VoteResultRow[] | null;
}
