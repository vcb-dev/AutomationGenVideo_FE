import { User, UserRole } from '@/types/auth';
import { canAccessRoute } from '../permissions';
import { getRequiredPermissionForPath } from '@/config/permission-routes';
import { getDefaultPermissionsForRole } from '@/config/permission-tree';
import {
  isAllowedPostLoginPath,
  peekPostLoginPath,
  rememberPostLoginPath,
  resolvePostLoginPath,
  takePostLoginPath,
} from '../post-login-redirect';
import { buildJoinUrl, voteApiError } from '../vote-class/api';
import { revealBeats, revealOrder } from '@/components/vote-class/ResultsPresentation';

/** "Bình chọn trong lớp": ai vào được trang nào, và đăng nhập xong quay về đúng lớp vừa quét QR. */

function makeUser(roles: UserRole[], permissions?: string[]): User {
  return {
    id: 'u1',
    email: 'hocvien@vcbi.vn',
    full_name: 'Học viên',
    roles,
    permissions,
    is_active: true,
    total_login_count: 1,
    total_action_count: 1,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };
}

const LIST = '/dashboard/tools/class-vote';
const HOST = '/dashboard/tools/class-vote/host/abc';
const JOIN = '/dashboard/class-vote/abc?t=xyz';

describe('Quyền trang Bình chọn trong lớp', () => {
  it('map đường dẫn → quyền', () => {
    expect(getRequiredPermissionForPath(LIST)).toBe('tools:vote:use');
    expect(getRequiredPermissionForPath(HOST)).toBe('tools:vote:host');
    // Trang quét QR không gắn quyền: ai đăng nhập cũng điểm danh được (BE tự kiểm mã QR).
    expect(getRequiredPermissionForPath(JOIN)).toBeNull();
  });

  it('quyền mặc định: MEMBER chỉ dùng, LEADER tổ chức được', () => {
    expect(getDefaultPermissionsForRole(UserRole.MEMBER)).toContain('tools:vote:use');
    expect(getDefaultPermissionsForRole(UserRole.MEMBER)).not.toContain('tools:vote:host');
    expect(getDefaultPermissionsForRole(UserRole.LEADER)).toEqual(
      expect.arrayContaining(['tools:vote:use', 'tools:vote:host']),
    );
  });

  it('MEMBER mặc định vào danh sách + trang quét, không vào trang tổ chức', () => {
    const member = makeUser([UserRole.MEMBER], getDefaultPermissionsForRole(UserRole.MEMBER));
    expect(canAccessRoute(member, LIST)).toBe(true);
    expect(canAccessRoute(member, JOIN)).toBe(true);
    expect(canAccessRoute(member, HOST)).toBe(false);
  });

  it('chỉ có quyền tổ chức vẫn mở được danh sách lớp', () => {
    const hostOnly = makeUser([UserRole.LEADER], ['tools:vote:host']);
    expect(canAccessRoute(hostOnly, LIST)).toBe(true);
    expect(canAccessRoute(hostOnly, HOST)).toBe(true);
  });

  it('người bị tắt quyền vẫn quét QR điểm danh được', () => {
    const none = makeUser([UserRole.MEMBER], ['tasks:list']);
    expect(canAccessRoute(none, LIST)).toBe(false);
    expect(canAccessRoute(none, JOIN)).toBe(true);
  });
});

describe('Quay lại trang đã quét sau đăng nhập', () => {
  beforeEach(() => sessionStorage.clear());

  it('chỉ nhận đường dẫn nội bộ của trang quét QR', () => {
    expect(isAllowedPostLoginPath(JOIN)).toBe(true);
    for (const bad of [
      '',
      null,
      undefined,
      'https://evil.com/dashboard/class-vote/x',
      '//evil.com/dashboard/class-vote/x',
      '/\\evil.com',
      '/dashboard/class-vote/../admin',
      '/dashboard/class-vote/%2e%2e/%2e%2e/admin',
      '/dashboard/class-vote/%2E%2E/admin',
      '/dashboard/class-vote/%E0%A4%A',
      '/dashboard/admin',
      'dashboard/class-vote/x',
    ]) {
      expect(isAllowedPostLoginPath(bad)).toBe(false);
    }
  });

  it('nhớ → xem trước không mất → lấy ra đúng một lần', () => {
    expect(rememberPostLoginPath(JOIN)).toBe(true);
    expect(peekPostLoginPath()).toBe(JOIN);
    expect(takePostLoginPath()).toBe(JOIN);
    expect(peekPostLoginPath()).toBeNull();
    expect(takePostLoginPath()).toBeNull();
  });

  it('không nhớ trang ngoài danh sách cho phép', () => {
    expect(rememberPostLoginPath('/dashboard/admin')).toBe(false);
    expect(resolvePostLoginPath(['MEMBER'])).toBe('/dashboard/manager/user-activity?tab=personal');
  });

  it('giá trị bị sửa tay trong sessionStorage không được dùng', () => {
    sessionStorage.setItem('post_login_redirect', '//evil.com');
    expect(resolvePostLoginPath(['ADMIN'])).toBe('/dashboard/admin');
  });

  it('có trang đã nhớ thì ưu tiên hơn trang mặc định theo role', () => {
    rememberPostLoginPath(JOIN);
    expect(resolvePostLoginPath(['ADMIN'])).toBe(JOIN);
  });
});

describe('Tiện ích Bình chọn', () => {
  it('dịch lỗi tiếng Anh của Nest sang câu dễ hiểu', () => {
    const e = (message: unknown) => ({ response: { data: { message } } });
    expect(voteApiError(e('Forbidden resource'), 'x')).toBe('Bạn không có quyền mở trang này');
    expect(voteApiError(e('Validation failed (uuid is expected)'), 'x')).toBe('Không tìm thấy lớp');
    expect(voteApiError(e(['Chỉ được chọn tối đa 3 team']), 'x')).toBe('Chỉ được chọn tối đa 3 team');
    expect(voteApiError(new Error('network'), 'Mất mạng')).toBe('Mất mạng');
  });

  it('link QR mã hoá token', () => {
    expect(buildJoinUrl('https://x.vn', 'id1', 'a b')).toBe('https://x.vn/dashboard/class-vote/id1?t=a%20b');
  });

  it('trước giải 1 có nhịp "Và … là…" cho hồi hộp', () => {
    const beats = revealBeats(
      revealOrder([
        { team: 'A', rank: 1, prize: 'Giải 1', tied: false },
        { team: 'B', rank: 2, prize: 'Giải 2', tied: false },
      ]),
    );
    expect(beats.map((b) => `${b.kind}:${b.group.prize}`)).toEqual(['reveal:Giải 2', 'teaser:Giải 1', 'reveal:Giải 1']);
  });

  it('trình chiếu từ giải thấp lên giải 1, đồng giải chung một bục, bỏ team không giải', () => {
    const order = revealOrder([
      { team: 'A', rank: 1, prize: 'Giải 1', tied: false },
      { team: 'B', rank: 2, prize: 'Giải 2', tied: true },
      { team: 'C', rank: 2, prize: 'Giải 2', tied: true },
      { team: 'D', rank: 4, prize: 'Giải 4', tied: false },
      { team: 'E', rank: 5, prize: null, tied: false },
    ]);
    expect(order.map((g) => [g.prize, g.teams.map((t) => t.team)])).toEqual([
      ['Giải 4', ['D']],
      ['Giải 2', ['B', 'C']],
      ['Giải 1', ['A']],
    ]);
  });
});
