/**
 * Tiện ích nén và chuẩn hoá định dạng ảnh phía trình duyệt trước khi tải lên máy chủ.
 */

export const BROWSER_SAFE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_RAW_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;

export const IMAGE_TOO_LARGE_MESSAGE = 'Ảnh vượt quá giới hạn 10MB, vui lòng chọn ảnh nhẹ hơn.';
export const HEIC_UNSUPPORTED_MESSAGE =
  'Trình duyệt máy tính không đọc được định dạng ảnh HEIC của iPhone. Hãy chuyển sang JPG/PNG hoặc quét mã QR để tải trực tiếp từ điện thoại.';

const NON_SAFE_IMAGE_EXT_RE = /\.(heic|heif|avif)$/i;
const ANY_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|svg|heic|heif|avif|bmp|tiff?)$/i;

/** Lỗi kiểm tra ảnh hiển thị nguyên văn tiếng Việt cho người dùng qua apiErrorMessage. */
export class ImageCompressionError extends Error {
  readonly isUserFacing = true;

  constructor(message: string) {
    super(message);
    this.name = 'ImageCompressionError';
  }
}

const compressedFiles = new WeakSet<File>();

/** Kiểm tra file đã qua bước nén/chuẩn hoá để tránh vẽ lại canvas lần hai. */
export function isImageAlreadyCompressed(file: File): boolean {
  return compressedFiles.has(file);
}

/** Đánh dấu file đã đạt chuẩn nén để tái sử dụng ở bước upload. */
export function markImageCompressed(file: File): File {
  compressedFiles.add(file);
  return file;
}

/** Nhận diện file là ảnh dựa trên MIME hoặc đuôi tên file (kể cả khi iPhone/Windows để trống MIME). */
export function isCandidateImageFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (NON_SAFE_IMAGE_EXT_RE.test(file.name || '')) return true;
  if (mime.startsWith('image/')) return true;
  if (!mime && ANY_IMAGE_EXT_RE.test(file.name || '')) return true;
  return false;
}

/** Kiểm tra file ảnh bắt buộc phải chuyển sang JPEG để hiển thị được trên mọi trình duyệt. */
export function requiresJpegConversion(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (NON_SAFE_IMAGE_EXT_RE.test(file.name || '')) return true;
  if (mime === 'image/svg+xml' || mime === 'image/gif') return false;
  if (mime.startsWith('image/')) return !BROWSER_SAFE_MIMES.has(mime);
  if (!mime && /\.(bmp|tiff?)$/i.test(file.name || '')) return true;
  return false;
}

function toJpegFileName(originalName: string): string {
  const stripped = (originalName || 'photo').replace(/\.[^.]+$/, '');
  return `${stripped || 'photo'}.jpg`;
}

export async function compressImage(
  file: File,
  options: { maxWidth?: number; maxHeight?: number; quality?: number } = {},
): Promise<File> {
  const { maxWidth = 1600, maxHeight = 1600, quality = 0.8 } = options;

  if (compressedFiles.has(file)) {
    return file;
  }

  if (!isCandidateImageFile(file)) {
    return file;
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new ImageCompressionError(IMAGE_TOO_LARGE_MESSAGE);
  }

  const mime = (file.type || '').trim().toLowerCase();
  if (mime === 'image/svg+xml' || mime === 'image/gif') {
    if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
      throw new ImageCompressionError(IMAGE_TOO_LARGE_MESSAGE);
    }
    return file;
  }

  const mustConvert = requiresJpegConversion(file);

  // Chỉ bỏ qua nén với ảnh nhỏ thuộc định dạng chuẩn; ảnh HEIC/HEIF/AVIF bắt buộc phải xuất ra JPEG
  if (!mustConvert && file.size <= 300 * 1024) {
    return markImageCompressed(file);
  }

  return new Promise<File>((resolve, reject) => {
    const fallbackOrReject = () => {
      if (mustConvert) {
        reject(new ImageCompressionError(HEIC_UNSUPPORTED_MESSAGE));
        return;
      }
      if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
        reject(new ImageCompressionError(IMAGE_TOO_LARGE_MESSAGE));
        return;
      }
      resolve(file);
    };

    if (
      typeof window === 'undefined' ||
      typeof Image === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      fallbackOrReject();
      return;
    }

    let objectUrl = '';
    try {
      objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onerror = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        fallbackOrReject();
      };

      img.onload = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        let width = img.width || 1;
        let height = img.height || 1;

        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.max(1, Math.round((height * maxWidth) / width));
            width = maxWidth;
          } else {
            width = Math.max(1, Math.round((width * maxHeight) / height));
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          fallbackOrReject();
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              fallbackOrReject();
              return;
            }

            // Với ảnh chuẩn đã nhẹ sẵn hơn bản nén thì giữ file gốc; ảnh HEIC bắt buộc lấy bản JPEG
            if (!mustConvert && blob.size >= file.size) {
              if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
                reject(new ImageCompressionError(IMAGE_TOO_LARGE_MESSAGE));
                return;
              }
              resolve(markImageCompressed(file));
              return;
            }

            if (blob.size > MAX_UPLOAD_IMAGE_BYTES) {
              reject(new ImageCompressionError(IMAGE_TOO_LARGE_MESSAGE));
              return;
            }

            const compressedFile = new File([blob], toJpegFileName(file.name), {
              type: 'image/jpeg',
            });
            resolve(markImageCompressed(compressedFile));
          },
          'image/jpeg',
          quality,
        );
      };

      img.src = objectUrl;
    } catch {
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(objectUrl);
      }
      fallbackOrReject();
    }
  });
}
