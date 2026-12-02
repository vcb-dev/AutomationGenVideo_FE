'use client';

import { useEffect, useState } from 'react';
import { fetchMemsLimits, MemsLimits } from './api';

let cached: Promise<MemsLimits> | null = null;

/** Giới hạn nghiệp vụ từ BE; null khi chưa tải xong hoặc tải lỗi (BE vẫn chặn lại lần cuối). */
export function useMemsLimits(enabled = true): MemsLimits | null {
  const [limits, setLimits] = useState<MemsLimits | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    cached ??= fetchMemsLimits().catch((error) => {
      cached = null;
      throw error;
    });
    cached.then((value) => alive && setLimits(value)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return limits;
}
