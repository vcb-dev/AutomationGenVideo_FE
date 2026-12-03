'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth-store';
import RoutePermissionGuard from '@/components/layout/RoutePermissionGuard';
import Header from '@/components/layout/Header';
import { BackgroundTaskManager } from '@/components/social/BackgroundTaskManager';
import { fetchWithAuth } from '@/lib/api-client';
import { rememberPostLoginPath } from '@/lib/post-login-redirect';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuthStore(s => ({
    user: s.user,
    isAuthenticated: s.isAuthenticated,
    logout: s.logout,
  }));
  const [isHydrated, setIsHydrated] = useState(() => {
    if (typeof window === 'undefined') return false;
    try { return !!useAuthStore.getState().user; } catch { return false; }
  });
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [allowedMenuIds, setAllowedMenuIds] = useState<string[]>([]);

  useEffect(() => {
    setIsHydrated(true);
    router.prefetch('/');
  }, [router]);

  useEffect(() => {
    if (!isHydrated || isLoggingOut) return;
    if (!user && !isAuthenticated && !useAuthStore.getState().isLoading) {
      // Trang quét QR (Bình chọn trong lớp) mở trên điện thoại chưa đăng nhập: nhớ lại trang rồi đưa
      // thẳng tới form đăng nhập — đăng nhập xong LoginClient / Google callback trả về đúng lớp.
      const goToLogin = () => {
        const here = `${window.location.pathname}${window.location.search}`;
        router.push(rememberPostLoginPath(here) ? '/login' : '/');
      };
      useAuthStore.getState().loadUser().then(() => {
        if (!useAuthStore.getState().isAuthenticated) {
          goToLogin();
        }
      }).catch(() => {
        goToLogin();
      });
    }
  }, [isHydrated, isAuthenticated, user, router, isLoggingOut]);

  useEffect(() => {
    const CACHE_KEY = 'perm_menu_ids';
    const CACHE_TTL = 5 * 60 * 1000;

    const fetchPermissions = async () => {
      if (!user) return;

      try {
        const cached = sessionStorage.getItem(CACHE_KEY);
        if (cached) {
          const { data, ts } = JSON.parse(cached);
          if (Date.now() - ts < CACHE_TTL) {
            setAllowedMenuIds(data);
            return;
          }
        }
      } catch { /* ignore */ }

      try {
        // Phải có giá trị mặc định giống api-client.ts. Thiếu nó thì khi .env trống, chuỗi
        // thành "undefined/role-permissions/my-tabs" và trình duyệt ghép vào đường dẫn hiện
        // tại — mọi trang dashboard đều ăn một lỗi 404 vô hình.
        const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
        const response = await fetchWithAuth(`${apiBase}/role-permissions/my-tabs`);
        if (response.ok) {
          const data = await response.json();
          setAllowedMenuIds(data);
          try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() })); } catch { /* ignore */ }
        }
      } catch (err) {
        console.error('Failed to fetch header permissions', err);
      }
    };
    fetchPermissions();
  }, [user]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try { sessionStorage.removeItem('perm_menu_ids'); } catch { /* ignore */ }
    // PHẢI await xong logout() rồi mới router.replace(): gọi rồi điều hướng ngay trong cùng
    // tick (kể cả gọi trước) vẫn khiến Next.js huỷ request /auth/logout đang bay giữa chừng
    // (net::ERR_FAILED — đã tự test bằng Playwright), nên cookie/refresh_token_hash phía
    // server không bao giờ bị xoá dù UI đã báo đăng xuất thành công.
    await logout();
    router.replace('/');
  };

  if (!isHydrated || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  // Trang quét QR / bầu trên điện thoại (Bình chọn trong lớp): bỏ header dashboard — trên điện thoại
  // header chiếm ~1/4 màn hình và menu dễ dẫn học viên đi lạc khỏi lớp giữa buổi.
  if (pathname?.startsWith('/dashboard/class-vote/')) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0E14]">
        <Suspense fallback={null}>
          <RoutePermissionGuard user={user} />
        </Suspense>
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Ẩn mục trên menu thôi là chưa đủ — link vẫn dán vào được. Đây là chốt chặn thật. */}
      <Suspense fallback={null}>
        <RoutePermissionGuard user={user} />
      </Suspense>

      <Header
        user={user}
        onLogout={handleLogout}
        allowedMenuIds={allowedMenuIds}
      />

      <main className="flex-1 p-6">
        {children}
      </main>
      <BackgroundTaskManager />
    </div>
  );
}
