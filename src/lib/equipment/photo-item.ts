/**
 * Một tấm ảnh người dùng vừa chọn ở màn tạo phiếu, bàn giao, nhận trả hoặc báo sự cố.
 */
export interface PhotoItem {
  file?: File;
  previewUrl: string;
  name: string;
  /** Đánh dấu ảnh tự động kế thừa từ phiếu mượn của người mượn */
  isInherited?: boolean;
  /** ID ảnh đã tải lên thành công để không tải lại khi gửi form lần hai */
  uploadedId?: string;
  /** Bộ nhớ đệm ID ảnh theo từng mã thiết bị cho ảnh chụp chung nhiều máy */
  uploadedIdsByAsset?: Record<string, string>;
}
