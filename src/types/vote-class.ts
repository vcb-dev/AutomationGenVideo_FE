/** Kiểu dữ liệu "Bình chọn trong lớp" — khớp response của BE /vote-classes. */

export type VoteClassStatus = 'CHECKIN' | 'VOTING' | 'ENDED';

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
  /** Đã kết thúc khi chưa từng mở bầu (đóng lớp không bầu — không có kết quả). */
  withoutVoting: boolean;
  /** Người tổ chức đã công bố kết quả. */
  published: boolean;
  /** Phiếu của mình: null = mình không điểm danh lớp này. */
  myVoted: boolean | null;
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
  me: {
    teamName: string | null;
    blockedTeams: string[];
    votedAt: string | null;
    /** Tự chọn team, đang chờ người tổ chức xác nhận. */
    teamPending: boolean;
  };
  candidates: Array<{ team: string; isMine: boolean }>;
  myChoices: string[];
  progress: VoteProgress;
  lateAdds: VoteLateAdd[];
  /** null tới khi người tổ chức công bố. */
  results: VoteResultRow[] | null;
}
