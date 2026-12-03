import { UserRole } from "@/types/auth";

/** Đích mặc định sau đăng nhập theo role (ưu tiên: Admin → Leader → Manager). */
export function getDashboardPathForRoles(roles: string[] | undefined | null): string {
  const r = roles ?? [];
  if (r.includes(UserRole.ADMIN)) return "/dashboard/admin";
  if (r.includes(UserRole.LEADER)) return "/dashboard/leader";
  if (r.includes(UserRole.MANAGER)) return "/dashboard/admin";
  return "/dashboard/manager/user-activity?tab=personal";
}

/**
 * "Đăng nhập xong quay lại đúng trang đang mở" — hiện chỉ bật cho trang quét QR Bình chọn trong lớp:
 * học viên quét QR bằng điện thoại chưa đăng nhập, đăng nhập (mật khẩu hoặc Google) xong phải về
 * đúng lớp chứ không về dashboard. Lưu ở sessionStorage: sống qua vòng redirect Google trong cùng
 * tab, tự mất khi đóng tab.
 *
 * Chỉ nhận đường dẫn NỘI BỘ thuộc danh sách cho phép — chặn open redirect kiểu `//evil.com`.
 */
const PENDING_KEY = "post_login_redirect";
const ALLOWED_PREFIXES = ["/dashboard/class-vote/"];

export function isAllowedPostLoginPath(path: string | null | undefined): path is string {
  if (!path || typeof path !== "string") return false;
  // Giải mã trước khi kiểm: "%2e%2e" = ".." — trình duyệt chuẩn hoá đường dẫn và vượt ra ngoài allowlist.
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return false;
  }
  for (const p of [path, decoded]) {
    if (!p.startsWith("/") || p.startsWith("//") || p.includes("\\") || p.includes("..")) return false;
  }
  return ALLOWED_PREFIXES.some((p) => path.startsWith(p));
}

/** Ghi nhớ trang đang mở nếu nó được phép quay lại sau đăng nhập. Trả true nếu đã ghi nhớ. */
export function rememberPostLoginPath(path: string): boolean {
  if (!isAllowedPostLoginPath(path)) return false;
  try {
    sessionStorage.setItem(PENDING_KEY, path);
    return true;
  } catch {
    return false;
  }
}

/** Xem (không xoá) trang đang chờ quay lại — để trang đăng nhập biết người dùng đến từ QR lớp. */
export function peekPostLoginPath(): string | null {
  try {
    const path = sessionStorage.getItem(PENDING_KEY);
    return isAllowedPostLoginPath(path) ? path : null;
  } catch {
    return null;
  }
}

/** Lấy (và xoá) trang cần quay lại; không có hoặc không hợp lệ → null. */
export function takePostLoginPath(): string | null {
  try {
    const path = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return isAllowedPostLoginPath(path) ? path : null;
  } catch {
    return null;
  }
}

/** Đích sau đăng nhập: trang đã ghi nhớ (nếu có) rồi mới tới trang mặc định theo role. */
export function resolvePostLoginPath(roles: string[] | undefined | null): string {
  return takePostLoginPath() ?? getDashboardPathForRoles(roles);
}
