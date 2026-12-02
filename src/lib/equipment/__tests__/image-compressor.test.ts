import {
  BROWSER_SAFE_MIMES,
  HEIC_UNSUPPORTED_MESSAGE,
  IMAGE_TOO_LARGE_MESSAGE,
  ImageCompressionError,
  compressImage,
  isCandidateImageFile,
  isImageAlreadyCompressed,
  requiresJpegConversion,
} from '../image-compressor';
import { apiErrorMessage } from '../api-error';

describe('image-compressor — Nén và chuyển đổi định dạng ảnh', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalImage = global.Image;

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    global.Image = originalImage;
    jest.restoreAllMocks();
  });

  it('giữ nguyên file chuẩn nếu kích thước nhỏ hơn 300KB', async () => {
    const smallFile = new File(['small-content'], 'avatar.png', { type: 'image/png' });
    const result = await compressImage(smallFile);
    expect(result).toBe(smallFile);
    expect(isImageAlreadyCompressed(result)).toBe(true);
  });

  it('giữ nguyên file không phải ảnh (ví dụ: pdf, docx)', async () => {
    const docFile = new File([new ArrayBuffer(500 * 1024)], 'document.pdf', {
      type: 'application/pdf',
    });
    const result = await compressImage(docFile);
    expect(result).toBe(docFile);
  });

  it('giữ nguyên file SVG hoặc GIF hợp lệ', async () => {
    const svgFile = new File([new ArrayBuffer(400 * 1024)], 'icon.svg', {
      type: 'image/svg+xml',
    });
    const result = await compressImage(svgFile);
    expect(result).toBe(svgFile);
  });

  it('không crash và fallback trả về file chuẩn gốc khi thiếu canvas context hoặc lỗi load ảnh', async () => {
    const largeFile = new File([new ArrayBuffer(1024 * 1024)], 'photo.jpg', {
      type: 'image/jpeg',
    });
    const result = await compressImage(largeFile);
    expect(result).toBeDefined();
    expect(result.name).toContain('photo');
  });

  it('nhận diện đúng BROWSER_SAFE_MIMES và các định dạng bắt buộc chuyển sang JPEG (.heic/.heif/.avif)', () => {
    expect(BROWSER_SAFE_MIMES.has('image/jpeg')).toBe(true);
    expect(BROWSER_SAFE_MIMES.has('image/png')).toBe(true);
    expect(BROWSER_SAFE_MIMES.has('image/webp')).toBe(true);
    expect(BROWSER_SAFE_MIMES.has('image/heic')).toBe(false);

    expect(isCandidateImageFile({ name: 'IMG_0192.HEIC', type: '' })).toBe(true);
    expect(requiresJpegConversion({ name: 'IMG_0192.HEIC', type: '' })).toBe(true);
    expect(requiresJpegConversion({ name: 'IMG_0192.heif', type: 'application/octet-stream' })).toBe(true);
    expect(requiresJpegConversion({ name: 'shot.avif', type: 'image/avif' })).toBe(true);
    expect(requiresJpegConversion({ name: 'clean.jpg', type: 'image/jpeg' })).toBe(false);
  });

  it('chặn ngay file gốc vượt 25MB bằng thông báo tiếng Việt thân thiện', async () => {
    const huge = new File(['x'], 'raw-camera.jpg', { type: 'image/jpeg' });
    Object.defineProperty(huge, 'size', { value: 26 * 1024 * 1024 });

    await expect(compressImage(huge)).rejects.toThrow(ImageCompressionError);
    await expect(compressImage(huge)).rejects.toThrow(IMAGE_TOO_LARGE_MESSAGE);
  });

  it('chặn file chuẩn > 10MB nếu sau nén hoặc fallback vẫn vượt trần 10MB của BE', async () => {
    const over10Mb = new File(['x'], 'uncompressed.png', { type: 'image/png' });
    Object.defineProperty(over10Mb, 'size', { value: 12 * 1024 * 1024 });

    await expect(compressImage(over10Mb)).rejects.toThrow(IMAGE_TOO_LARGE_MESSAGE);
  });

  it('sửa bẫy .HEIC trên iPhone Safari: file .HEIC nhỏ (<300KB) hoặc JPEG nở dung lượng lớn hơn file gốc vẫn BẮT BUỘC xuất ra .jpg', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:mock-heic');
    URL.revokeObjectURL = jest.fn();

    class MockSafariImage {
      width = 1200;
      height = 900;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    global.Image = MockSafariImage as unknown as typeof Image;

    const drawImage = jest.fn();
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);

    // Giả lập JPEG xuất ra 250KB lớn hơn file .HEIC gốc 150KB (<= 300KB và blob.size >= file.size)
    const jpegBlob = new Blob([new Uint8Array(250 * 1024)], { type: 'image/jpeg' });
    jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(jpegBlob);
    });

    const smallHeic = new File([new Uint8Array(150 * 1024)], 'IMG_8899.HEIC', { type: '' });
    const converted = await compressImage(smallHeic);

    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(converted.name).toBe('IMG_8899.jpg');
    expect(converted.type).toBe('image/jpeg');
    expect(converted.size).toBe(250 * 1024);

    // Gọi lần 2 trên file đã nén thì không vẽ lại canvas lần nữa
    const secondPass = await compressImage(converted);
    expect(secondPass).toBe(converted);
    expect(drawImage).toHaveBeenCalledTimes(1);
  });

  it('trên trình duyệt máy tính không đọc được .HEIC (onerror), ném lỗi tiếng Việt rõ ràng thay vì đẩy file hỏng lên BE', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:mock-heic-pc');
    URL.revokeObjectURL = jest.fn();

    class MockChromeImageError {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onerror?.(), 0);
      }
    }
    global.Image = MockChromeImageError as unknown as typeof Image;

    const brokenHeic = new File([new Uint8Array(500 * 1024)], 'IMG_0001.heic', {
      type: 'image/heic',
    });

    let caught: unknown;
    try {
      await compressImage(brokenHeic);
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeInstanceOf(ImageCompressionError);
    expect(apiErrorMessage(caught, 'dự phòng')).toBe(HEIC_UNSUPPORTED_MESSAGE);
  });
});
