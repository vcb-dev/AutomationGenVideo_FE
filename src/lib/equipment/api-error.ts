/**
 * Lấy câu lỗi tiếng Việt đọc được từ phản hồi API hoặc lỗi kiểm tra phía trình duyệt.
 */

const NETWORK_OFFLINE_MESSAGE =
  'Mất kết nối tới máy chủ. Dữ liệu trên màn hình vẫn giữ nguyên — kiểm tra mạng rồi bấm lại.';
const REQUEST_TIMEOUT_MESSAGE =
  'Máy chủ phản hồi quá lâu. Dữ liệu trên màn hình vẫn giữ nguyên — bấm lại sau giây lát.';

function translateKnownRawMessage(raw: string): string {
  const trimmed = raw.trim();
  if (/^network error$/i.test(trimmed) || /^failed to fetch$/i.test(trimmed)) {
    return NETWORK_OFFLINE_MESSAGE;
  }
  if (/^timeout of \d+\s*ms exceeded$/i.test(trimmed) || /^econnaborted$/i.test(trimmed)) {
    return REQUEST_TIMEOUT_MESSAGE;
  }
  return trimmed;
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  if (
    error &&
    typeof error === 'object' &&
    'isUserFacing' in error &&
    (error as { isUserFacing?: boolean }).isUserFacing === true &&
    error instanceof Error &&
    error.message.trim()
  ) {
    return error.message.trim();
  }

  const err = error as {
    response?: { status?: number; data?: { message?: unknown } };
    code?: string;
    message?: unknown;
  };

  if (error && typeof error === 'object' && 'config' in error && !err.response) {
    const isTimeout =
      err.code === 'ECONNABORTED' ||
      err.code === 'ETIMEDOUT' ||
      (typeof err.message === 'string' && /^timeout of \d+/i.test(err.message.trim()));
    return isTimeout ? REQUEST_TIMEOUT_MESSAGE : NETWORK_OFFLINE_MESSAGE;
  }

  const message = err?.response?.data?.message;

  if (Array.isArray(message)) {
    const parts = message
      .filter((part): part is string => typeof part === 'string' && !!part.trim())
      .map(translateKnownRawMessage);
    if (parts.length > 0) return parts.join('; ');
  }

  if (typeof message === 'string' && message.trim()) {
    return translateKnownRawMessage(message);
  }

  return fallback;
}
