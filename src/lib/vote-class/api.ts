import { apiClient } from '@/lib/api-client';
import type {
  ResolveAwardAction,
  VoteClassList,
  VoteClassMode,
  VoteAwardTarget,
  VoteHostView,
  VoteJoinInfo,
  VoteMyView,
  VotePeopleSearch,
} from '@/types/vote-class';

/** Lớp gọi API "Bình chọn trong lớp". Mọi luật (mã QR, team mình, bầu 1 lần...) do BE kiểm. */

const BASE = '/vote-classes';

/** Câu báo lỗi BE trả về thay vì "Request failed with status code 400". */
export function voteApiError(err: unknown, fallback: string): string {
  const raw = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  const msg = Array.isArray(raw) ? String(raw[0] ?? '') : typeof raw === 'string' ? raw : '';
  if (!msg) return fallback;
  // Câu báo lỗi chung (tiếng Anh) của NestJS → câu người dùng hiểu được.
  if (msg === 'Forbidden resource') return 'Bạn không có quyền mở trang này';
  if (/uuid is expected/i.test(msg)) return 'Không tìm thấy lớp';
  return msg;
}

/** Link mã hoá trong QR — trang học viên quét để điểm danh + bầu. */
export function buildJoinUrl(origin: string, classId: string, token: string): string {
  return `${origin}/dashboard/class-vote/${classId}?t=${encodeURIComponent(token)}`;
}

export async function listClasses(): Promise<VoteClassList> {
  const { data } = await apiClient.get<VoteClassList>(BASE);
  return data;
}

/** `mode` AWARDS: `prizeNames` là tên từng giải thưởng (mỗi giải một vòng bầu). */
/** `awardTargets`: trao giải — loại từng giải (cùng thứ tự prizeNames), TEAM bầu đội / PERSON bầu một người. */
export async function createClass(
  title: string,
  prizeNames: string[],
  mode: VoteClassMode = 'RANKED',
  awardTargets?: VoteAwardTarget[],
): Promise<{ id: string }> {
  const { data } = await apiClient.post<{ id: string }>(BASE, {
    title,
    prizeNames,
    mode,
    ...(mode === 'AWARDS' && awardTargets ? { awardTargets } : {}),
  });
  return data;
}

/** Trao giải — giải hoà / không có phiếu: trao đồng giải, bầu lại giữa các đội hoà, hoặc không trao. */
export function resolveAward(classId: string, awardId: string, action: ResolveAwardAction) {
  return apiClient.post<{ winners?: string[]; roundId?: string }>(`${BASE}/${classId}/awards/${awardId}/resolve`, { action });
}

export async function fetchHostView(classId: string, signal?: AbortSignal): Promise<VoteHostView> {
  const { data } = await apiClient.get<VoteHostView>(`${BASE}/${classId}/host`, { signal });
  return data;
}

export function rotateQr(classId: string) {
  return apiClient.post<{ qrToken: string }>(`${BASE}/${classId}/rotate-qr`);
}

export function updateAttendeeTeam(classId: string, attendeeId: string, teamName: string) {
  return apiClient.patch(`${BASE}/${classId}/attendees/${attendeeId}`, { teamName });
}

export function removeAttendee(classId: string, attendeeId: string) {
  return apiClient.delete(`${BASE}/${classId}/attendees/${attendeeId}`);
}

export async function searchPeople(
  classId: string,
  q: string,
  kind: 'host' | 'attendee',
  signal?: AbortSignal,
): Promise<VotePeopleSearch> {
  const { data } = await apiClient.get<VotePeopleSearch>(`${BASE}/${classId}/people`, { params: { q, kind }, signal });
  return data;
}

export function setCoHosts(classId: string, userIds: string[]) {
  return apiClient.put<{ coHostIds: string[] }>(`${BASE}/${classId}/co-hosts`, { userIds });
}

/** Thêm tay người đến muộn. `teamOnBallot=false`: team của họ không có trên phiếu (đã chốt lúc đóng QR). */
export function addAttendee(classId: string, userId: string, teamName?: string) {
  return apiClient.post<{ teamName: string; teamOnBallot: boolean; late: boolean }>(`${BASE}/${classId}/attendees`, {
    userId,
    teamName,
  });
}

/** Link mở phiếu (không kèm mã điểm danh) — cho người đã được thêm tay; ai chưa có trong lớp mở cũng không vào được. */
export function buildClassUrl(origin: string, classId: string): string {
  return `${origin}/dashboard/class-vote/${classId}`;
}

/**
 * Mở vòng bầu (còn điểm danh thì đóng QR luôn). `teams` rỗng = mọi team có mặt; `title` rỗng = "Vòng N".
 */
export function openRound(classId: string, input: { roundId?: string; title?: string; teams?: string[] }) {
  return apiClient.post<{ roundId: string; number: number; title: string; candidateTeams: string[] }>(
    `${BASE}/${classId}/rounds`,
    input,
  );
}

/** Kết thúc vòng đang mở: khoá phiếu vòng đó, ra kết quả (chưa công bố). */
export function endRound(classId: string, roundId?: string) {
  // roundId = vòng lúc mở hộp xác nhận — người tổ chức khác đã sang vòng mới thì BE từ chối (không kết thúc nhầm).
  return apiClient.post<{ roundId: string; number: number }>(`${BASE}/${classId}/rounds/current/end`, { roundId });
}

/** Kết thúc lớp — đóng hẳn buổi (vòng đang mở cũng kết thúc). */
export function endClass(classId: string) {
  return apiClient.post(`${BASE}/${classId}/end`);
}

/** Công bố kết quả một vòng cho học viên (trình chiếu xong / bấm công bố). */
export function publishRound(classId: string, roundId: string) {
  return apiClient.post(`${BASE}/${classId}/rounds/${roundId}/publish`);
}

/** Học viên tự rời lớp (phiếu đã nộp ở các vòng trước vẫn giữ). */
export function leaveClass(classId: string) {
  return apiClient.post(`${BASE}/${classId}/leave`);
}

export async function fetchJoinInfo(classId: string, token: string): Promise<VoteJoinInfo> {
  const { data } = await apiClient.get<VoteJoinInfo>(`${BASE}/${classId}/join-info`, { params: { t: token } });
  return data;
}

export function joinClass(classId: string, token: string, teamName?: string) {
  return apiClient.post<{ teamName: string }>(`${BASE}/${classId}/join`, { token, teamName });
}

export async function fetchMyView(classId: string, signal?: AbortSignal): Promise<VoteMyView> {
  const { data } = await apiClient.get<VoteMyView>(`${BASE}/${classId}/me`, { signal });
  return data;
}

/** Nộp phiếu cho vòng `roundId` (vòng đang hiện trên màn) — BE từ chối nếu vòng đã đổi. */
export function submitBallot(classId: string, teams: string[], roundId?: string) {
  return apiClient.post<{ teams: string[] }>(`${BASE}/${classId}/ballot`, { teams, roundId });
}

/** Mỗi lần màn hình hỏi lại trạng thái (điểm danh / tiến độ bầu). */
export const VOTE_POLL_MS = 3000;
