'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { voteApiError, VOTE_POLL_MS } from './api';

/**
 * Hỏi lại BE vài giây một lần (chỉ khi tab đang hiện, và không chen vào lúc đang bấm một thao tác).
 * `stop` = true thì thôi hỏi (vd lớp đã kết thúc và đã công bố). `offline` = lần gần nhất lỗi mạng.
 */
export function usePoll<T>(fetcher: (signal: AbortSignal) => Promise<T>, stop: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const busyRef = useRef(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const ctrl = signal ? null : new AbortController();
    try {
      const next = await fetcherRef.current(signal ?? ctrl!.signal);
      setData(next);
      setError('');
      setOffline(false);
    } catch (err) {
      if (signal?.aborted) return;
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (!status) {
        setOffline(true); // không có phản hồi = mất mạng; giữ dữ liệu cũ trên màn hình
        return;
      }
      setOffline(false);
      setError(voteApiError(err, 'Không tải được dữ liệu'));
      // Không còn quyền / không còn trong lớp (vd bị người tổ chức xoá): bỏ màn cũ, đừng kẹt ở "Chờ mở bầu".
      if (status === 403 || status === 404) setData(null);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    refresh(ctrl.signal);
    if (stop) return () => ctrl.abort();
    const timer = setInterval(() => {
      if (!busyRef.current && document.visibilityState === 'visible') refresh(ctrl.signal);
    }, VOTE_POLL_MS);
    return () => {
      clearInterval(timer);
      ctrl.abort();
    };
  }, [refresh, stop]);

  /** Chạy một thao tác (khoá việc hỏi lại trong lúc chạy), xong thì tải lại ngay. */
  const runAction = useCallback(
    async <R,>(action: () => Promise<R>): Promise<R> => {
      busyRef.current = true;
      try {
        return await action();
      } finally {
        await refresh();
        busyRef.current = false;
      }
    },
    [refresh],
  );

  return { data, error, offline, refresh, runAction };
}
