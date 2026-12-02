import { apiClient } from '../api-client';
import { compressImage } from './image-compressor';
import type { AffectedRequests } from './inspection';

export interface Asset {
  id: string;
  asset_code: string;
  serial_number: string;
  status: string;
  condition: string;
  model: {
    id: string;
    name: string;
    is_disabled?: boolean;
    category: { id: string; name: string; is_disabled?: boolean };
  };
  location: { id: string; name: string } | null;
  /** Danh sách kho chỉ kèm ảnh đại diện; màn chi tiết trả đủ bộ. */
  photos?: AssetPhoto[];
}

export interface AvailabilityResponse {
  available: number;
  enough: boolean;
  shortBy: number;
  bufferMinutes: number;
  bufferedTo: string;
}

export async function fetchAssets(params: { categoryId?: string; status?: string } = {}) {
  const { data } = await apiClient.get<Asset[]>('/mems/assets', { params });
  return data;
}

export async function checkAvailability(params: {
  modelId: string;
  fromTime: string;
  toTime: string;
  quantity: number;
}) {
  const { data } = await apiClient.get<AvailabilityResponse>('/mems/availability', { params });
  return data;
}

export interface BorrowLine {
  modelId: string;
  quantity: number;
  note?: string;
}

/** PERSONAL cần hai chữ ký: leader rồi admin. Bỏ trống thì BE hiểu là WORK. */
export type BorrowPurpose = 'WORK' | 'PERSONAL';

export interface CreateBorrowRequestPayload {
  project: string;
  place: string;
  purpose?: BorrowPurpose;
  fromTime: string;
  toTime: string;
  lines: BorrowLine[];
  note?: string;
  photoIds?: string[];
  /** Khoá chống gửi trùng, sinh một lần cho mỗi lần điền form. */
  clientRequestId?: string;
}

export async function createBorrowRequest(payload: CreateBorrowRequestPayload) {
  const { data } = await apiClient.post('/mems/requests', payload);
  return data as { id: string; request_code: string; status: string };
}

export interface MemsLimits {
  maxBorrowDays: number;
  maxIntakeQuantity: number;
}

/** Giới hạn nghiệp vụ do BE cấu hình bằng biến môi trường; form đọc để chặn trước. */
export async function fetchMemsLimits() {
  const { data } = await apiClient.get<MemsLimits>('/mems/limits');
  return data;
}

export interface EquipmentCategory {
  id: string;
  code: string;
  name: string;
  buffer_minutes: number;
}

export interface Accessory {
  id: string;
  name: string;
  is_required?: boolean;
}

export interface EquipmentModel {
  id: string;
  name: string;
  manufacturer: string | null;
  reference_price: string | null;
  category: EquipmentCategory;
  accessories: Accessory[];
  _count: { assets: number };
}

export interface StorageLocation {
  id: string;
  name: string;
  /** Số máy đang nằm ở đây — vị trí còn máy thì BE chặn xoá. Vắng mặt ở vài endpoint cũ. */
  _count?: { assets: number };
}

export async function fetchCategories() {
  const { data } = await apiClient.get<EquipmentCategory[]>('/mems/categories');
  return data;
}

export async function createCategory(payload: {
  code: string;
  name: string;
  bufferMinutes?: number;
}) {
  const { data } = await apiClient.post<EquipmentCategory>('/mems/categories', payload);
  return data;
}

export async function deleteCategory(id: string) {
  const { data } = await apiClient.delete(`/mems/categories/${id}`);
  return data;
}

/**
 * Lấy model từ endpoint riêng chứ không gom từ danh sách máy: model vừa khai mà chưa nhập máy
 * nào sẽ không có trong danh sách máy, mà đó đúng là lúc form nhập kho cần tới nó.
 */
export async function fetchModels(categoryId?: string) {
  const { data } = await apiClient.get<EquipmentModel[]>('/mems/models', {
    params: categoryId ? { categoryId } : undefined,
  });
  return data;
}

export async function fetchLocations() {
  const { data } = await apiClient.get<StorageLocation[]>('/mems/locations');
  return data;
}

export async function createModel(payload: {
  categoryId: string;
  name: string;
  manufacturer?: string;
  referencePrice?: number;
  accessories?: string[];
  /** Thiếu khi trả chỉ ghi chú, không mở sự cố. */
  optionalAccessories?: string[];
}) {
  const { data } = await apiClient.post<EquipmentModel>('/mems/models', payload);
  return data;
}

export async function deleteModel(id: string) {
  const { data } = await apiClient.delete(`/mems/models/${id}`);
  return data;
}

export interface CreateAssetPayload {
  modelId: string;
  serialNumber?: string;
  serialNumbers?: string[];
  quantity?: number;
  locationId?: string;
  purchaseDate?: string;
  purchasePrice?: number;
  /** Tình trạng vật lý lúc nhập kho; bỏ trống thì BE hiểu là GOOD. */
  condition?: string;
  intakeNote?: string;
}

export interface CreateAssetResult extends Asset {
  assets?: Asset[];
  totalCreated?: number;
}

export async function createAsset(payload: CreateAssetPayload) {
  const { data } = await apiClient.post<CreateAssetResult>('/mems/assets', payload);
  return data;
}

export async function createLocation(payload: { name: string; parentId?: string }) {
  const { data } = await apiClient.post<StorageLocation>('/mems/locations', payload);
  return data;
}

export async function updateLocation(id: string, payload: { name: string; parentId?: string }) {
  const { data } = await apiClient.patch<StorageLocation>(`/mems/locations/${id}`, payload);
  return data;
}

/** Xoá mềm — BE giữ bản ghi, chỉ đánh dấu ngừng dùng. Chặn nếu vị trí còn chứa máy. */
export async function deleteLocation(id: string) {
  const { data } = await apiClient.delete<StorageLocation>(`/mems/locations/${id}`);
  return data;
}

export interface UpdateAssetPayload {
  modelId?: string;
  serialNumber?: string;
  /** Chuỗi rỗng = gỡ máy khỏi vị trí. Bỏ trống hẳn = giữ nguyên chỗ cũ. */
  locationId?: string;
  purchaseDate?: string;
  purchasePrice?: number;
  condition?: string;
  status?: string;
  note?: string;
  /** Trạng thái lúc mở form; BE trả 409 nếu máy đã đổi trạng thái do thao tác khác. */
  expectedStatus?: string;
}

export async function updateAsset(assetCode: string, payload: UpdateAssetPayload) {
  const { data } = await apiClient.patch<Asset & AffectedRequests>(
    `/mems/assets/${encodeURIComponent(assetCode)}`,
    payload,
  );
  return data;
}

/** Xoá hẳn máy cùng ảnh, nhật ký, biên bản và sự cố của nó; máy đang mượn/giữ chỗ thì BE chặn. */
export async function deleteAsset(assetCode: string) {
  const { data } = await apiClient.delete<{ success: boolean; message: string }>(
    `/mems/assets/${encodeURIComponent(assetCode)}`,
  );
  return data;
}

export interface PendingInspectionAsset extends Asset {
  location: { id: string; name: string } | null;
  returnLines?: {
    condition_before: string;
    condition_after: string;
    note: string | null;
    returnRecord: { returned_at: string } | null;
    incidents: { kind: string; description: string }[];
  }[];
  /** Mốc gần nhất trong nhật ký máy, để biết máy vào bàn kiểm tra bằng đường nào. */
  events?: { kind: string; title: string; detail: string | null }[];
}

/** NV-14: máy đang chờ kết luận kiểm tra. Chỉ quản lý kho gọi được (BE chặn bằng guard). */
export async function fetchPendingInspection() {
  const { data } = await apiClient.get<PendingInspectionAsset[]>('/mems/pending-inspection');
  return data;
}

/**
 * Kết luận kiểm tra, đưa máy ra khỏi bàn nhận.
 *
 * Kết luận `UNDER_MAINTENANCE` sinh thêm một lệnh bảo trì bỏ ngỏ điểm kết thúc — máy bận cho tới
 * khi có người đóng lệnh, không phải chỉ đổi cột trạng thái.
 */
export async function inspectAsset(
  assetCode: string,
  payload: { result: string; condition?: string; note?: string },
) {
  const { data } = await apiClient.post<Asset & AffectedRequests>(
    `/mems/assets/${encodeURIComponent(assetCode)}/inspect`,
    payload,
  );
  return data;
}

export interface AssetPhoto {
  id: string;
  url: string;
  storage: string;
  caption: string | null;
  is_primary: boolean;
  sort_order: number;
  created_at: string;
}

/**
 * Ảnh lưu trên đĩa máy chủ trả về đường dẫn tương đối `/api/mems/photos/...`. Ghép với gốc của
 * API để thẻ <img> trỏ đúng — nếu không, trình duyệt tìm ảnh ở cổng của FE và ra 404.
 *
 * Giá trị mặc định phải TRÙNG với api-client.ts. Lúc đầu tôi để chuỗi rỗng và ảnh hỏng ngay khi
 * .env trống, đúng tình trạng máy này đang gặp.
 *
 * Ảnh trên Google Drive đã là URL đầy đủ nên giữ nguyên.
 */
export function photoSrc(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(
    /\/api\/?$/,
    '',
  );
  return `${base}${url}`;
}

export async function fetchAssetPhotos(assetCode: string) {
  const { data } = await apiClient.get<AssetPhoto[]>(
    `/mems/assets/${encodeURIComponent(assetCode)}/photos`,
  );
  return data;
}

/**
 * Ảnh này chụp để làm gì — phải khớp với `PHOTO_PURPOSE` bên BE.
 *
 * Ảnh biên bản đi qua CHÍNH endpoint này, nên nếu không phân biệt thì mỗi lượt giao/nhận lại
 * đẩy thêm ảnh vào thư viện ảnh hồ sơ của máy, và ảnh đại diện ở bảng kho có thể rơi trúng một
 * tấm chụp vết xước.
 *
 * BE chưa có cột `purpose` thì bỏ qua trường này, ảnh vào thư viện như cũ — không vỡ gì.
 */
export type PhotoPurpose = 'CATALOG' | 'HANDOVER' | 'RETURN';

export async function uploadAssetPhoto(
  assetCode: string,
  file: File,
  caption?: string,
  purpose?: PhotoPurpose,
) {
  const compressed = await compressImage(file);
  const form = new FormData();
  form.append('photo', compressed);
  if (caption) form.append('caption', caption);
  if (purpose) form.append('purpose', purpose);
  const { data } = await apiClient.post<AssetPhoto>(
    `/mems/assets/${encodeURIComponent(assetCode)}/photos`,
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    },
  );
  return data;
}

export async function setPrimaryPhoto(photoId: string) {
  const { data } = await apiClient.post<AssetPhoto>(`/mems/photos/${photoId}/primary`);
  return data;
}

export async function deleteAssetPhoto(photoId: string) {
  await apiClient.delete(`/mems/photos/${photoId}`);
}

export async function uploadRequestPhoto(file: File) {
  const compressed = await compressImage(file);
  const form = new FormData();
  form.append('photo', compressed);
  const { data } = await apiClient.post<{ id: string; url: string }>('/mems/request-photos', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}
