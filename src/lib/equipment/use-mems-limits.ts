'use client';

import { useEffect, useRef, useState } from 'react';
import { fetchMemsLimits, MemsLimits } from './api';

let cached: Promise<MemsLimits> | null = null;

function loadDefaultLimits(): Promise<MemsLimits> {
  cached ??= fetchMemsLimits().catch((error) => {
    cached = null;
    throw error;
  });
  return cached;
}

/**
 * Giới hạn nghiệp vụ từ BE; null khi chưa tải xong hoặc tải lỗi (BE vẫn chặn lại lần cuối).
 * Luồng QR truyền hàm đọc theo vé: điện thoại không có phiên đăng nhập, gọi /mems/limits là bị đẩy về /login.
 */
export function useMemsLimits(fetcher?: () => Promise<MemsLimits>): MemsLimits | null {
  const [limits, setLimits] = useState<MemsLimits | null>(null);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    let alive = true;
    const load = fetcherRef.current ?? loadDefaultLimits;
    load()
      .then((value) => alive && setLimits(value))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return limits;
}
