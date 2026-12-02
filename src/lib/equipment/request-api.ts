import { apiClient } from '../api-client';
import { Asset, Accessory } from './api';

/**
 * Tầng gọi API cho luồng duyệt — gán serial — bàn giao — trả.
 *
 * Kiểu dữ liệu giữ đúng khoá snake_case của BE: đó là hợp đồng giữa hai đầu, đổi tên ở đây
 * là tự tạo thêm một bảng dịch phải bảo trì và một chỗ để sai.
 */

export interface RequestLine {
  id: string;
  model_id: string;
  quantity: number;
  status: string;
  note?: string | null;
  model: {
    id: string;
    name: string;
    category: { id: string; name: string };
    /**
     * Optional vì chỉ endpoint chi tiết phiếu mới trả kèm. Màn Duyệt cần nó để người ký biết
     * phải soạn thêm những gì ngoài thân máy — thiếu một cái sạc là buổi quay hỏng.
     */
    accessories?: Accessory[];
  };
  reservations?: { id: string; asset_id: string | null; asset: Asset | null }[];
}

export interface ApprovalRecord {
  id: string;
  level: number;
  decision: 'APPROVED' | 'REJECTED';
  decided_by: string;
  reason: string | null;
  decided_at: string;
}

export interface RequestExtensionInfo {
  id: string;
  requested_to_time: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requested_by: string;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
}

export type IncidentKind = 'CONDITION_WORSENED' | 'MISSING_ACCESSORY' | 'OVERDUE' | 'LOST';

export interface RequestIncidentItem {
  id: string;
  asset_id: string;
  kind: IncidentKind;
  description: string;
  status: string;
  created_at: string;
  reported_by: string | null;
  asset: { id: string; asset_code: string; serial_number: string | null };
  photos: string[];
  resolution_note?: string | null;
  resolved_at?: string | null;
}

export interface BorrowRequest {
  id: string;
  request_code: string;
  owner_id: string;
  /** Optional: chỉ endpoint danh sách và chi tiết phiếu mới trả kèm tên người mượn. */
  owner_name?: string;
  owner_email?: string | null;
  project: string;
  place: string;
  /** Phiếu cũ tạo trước khi có cột này đọc ra null — BE hiểu là WORK. */
  purpose?: 'WORK' | 'PERSONAL' | null;
  from_time: string;
  to_time: string;
  status: string;
  department: { id: string; name: string };
  lines: RequestLine[];
  approvals: ApprovalRecord[];
  /** BE tính sẵn để FE không phải dựng lại BR-22 lần thứ hai. */
  /** null với nhân viên: giá là dữ liệu nội bộ của kho. */
  total_value: number | null;
  required_levels: 1 | 2;
  approval_reasons: string[];
  approved_levels: number;
  /** Cấp kế tiếp chờ ai ký; null nghĩa là đã đủ chữ ký. BE tính trong `decorate()`. */
  next_approver_role: string | null;
  /** Ghi chú của người tạo phiếu */
  note?: string | null;
  /** URL đã ký của ảnh người mượn đính kèm phiếu */
  photos?: string[];
  /** Thông tin yêu cầu gia hạn nếu có */
  extension?: RequestExtensionInfo | null;
  /** Danh sách sự cố được báo trong quá trình mượn */
  incidents?: RequestIncidentItem[];
  /** Các lượt nhận trả, kèm tình trạng và ghi chú kho của từng máy (chỉ có ở chi tiết phiếu). */
  returns?: RequestReturnRecord[];
}

export interface RequestReturnRecord {
  returned_at: string;
  lines: {
    condition_before: string;
    condition_after: string;
    resulting_status: string;
    note: string | null;
    asset: { asset_code: string };
  }[];
}

export async function fetchRequests(status?: string) {
  const { data } = await apiClient.get<BorrowRequest[]>('/mems/requests', {
    params: status ? { status } : undefined,
  });
  return data;
}

export async function fetchRequest(id: string) {
  const { data } = await apiClient.get<BorrowRequest>(`/mems/requests/${id}`);
  return data;
}

export async function approveRequest(id: string, reason?: string) {
  const { data } = await apiClient.post(`/mems/requests/${id}/approve`, { reason });
  return data as BorrowRequest;
}

export async function rejectRequest(id: string, reason: string) {
  const { data } = await apiClient.post(`/mems/requests/${id}/reject`, { reason });
  return data as BorrowRequest;
}

export async function fetchAssignableAssets(lineId: string) {
  const { data } = await apiClient.get<Asset[]>(
    `/mems/request-lines/${lineId}/assignable-assets`,
  );
  return data;
}

export async function assignSerials(
  requestId: string,
  lines: { lineId: string; assetIds: string[] }[],
) {
  const { data } = await apiClient.post(`/mems/requests/${requestId}/assign`, { lines });
  return data as BorrowRequest;
}

export interface HandoverSheetUnit {
  asset: Asset;
  model: { id: string; name: string };
  accessories: Accessory[];
}

export async function fetchHandoverSheet(requestId: string) {
  const { data } = await apiClient.get<{ request: BorrowRequest; units: HandoverSheetUnit[] }>(
    `/mems/requests/${requestId}/handover-sheet`,
  );
  return data;
}

export interface AccessoryCheckPayload {
  accessoryId: string;
  isPresent: boolean;
}

export async function createHandover(
  requestId: string,
  payload: {
    receivedBy: string;
    note?: string;
    units: {
      assetId: string;
      condition: string;
      photoKeys: string[];
      accessories?: AccessoryCheckPayload[];
      note?: string;
    }[];
  },
) {
  const { data } = await apiClient.post(`/mems/requests/${requestId}/handover`, payload);
  return data;
}

export interface PendingReturnUnit {
  id: string;
  asset_id: string;
  condition: string;
  asset: Asset & { model: { id: string; name: string; accessories: Accessory[] } };
  photos: { id: string; storage_key: string; url?: string }[];
  /** Mảng URL ảnh lúc bàn giao đã ký từ BE để đối chiếu vết trầy tại bàn */
  handover_photo_urls?: string[];
  accessories: { accessory_id: string; is_present: boolean }[];
}

export async function fetchPendingReturns(requestId: string) {
  const { data } = await apiClient.get<{ request: BorrowRequest; units: PendingReturnUnit[] }>(
    `/mems/requests/${requestId}/pending-returns`,
  );
  return data;
}

export async function createReturn(
  requestId: string,
  payload: {
    note?: string;
    units: {
      assetId: string;
      condition: string;
      photoKeys: string[];
      accessories?: AccessoryCheckPayload[];
      note?: string;
      /** Chốt mất máy: không cần ảnh, máy giữ trạng thái Mất. */
      lost?: boolean;
    }[];
  },
) {
  const { data } = await apiClient.post(`/mems/requests/${requestId}/return`, payload);
  return data as {
    lines: { asset_id: string; resulting_status: string; incidents: { kind: string }[] }[];
  };
}

export interface AssetEvent {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  occurred_at: string;
  /** Tên người thao tác; chỉ quản lý kho nhận được. */
  actor_name?: string | null;
}

export interface AssetDetail {
  asset: Asset & {
    condition: string;
    purchase_price: string | null;
    model: { id: string; name: string; category: { id: string; name: string } };
  };
  events: AssetEvent[];
  next_reservation:
    | {
        from_time: string;
        to_time: string;
        /** Null khi phiếu là của người khác và người xem không phải quản lý kho. */
        request_line: { request: { request_code: string | null; project: string | null } };
      }
    | null;
  siblings_available: number;
}

export async function fetchAssetDetail(assetCode: string) {
  const { data } = await apiClient.get<AssetDetail>(
    `/mems/assets/${encodeURIComponent(assetCode)}`,
  );
  return data;
}

/** Một lượt mượn của máy — BE đã tính sẵn số ngày giữ và số ngày trễ. */
export interface AssetBorrowHistoryRow {
  borrowerId: string;
  borrowerName: string | null;
  project: string | null;
  handedOverAt: string | null;
  dueAt: string | null;
  returnedAt: string | null;
  /** Ghi chú kho lúc nhận lại máy (gồm Độ mới). */
  returnNote?: string | null;
  returnCondition?: string | null;
  returnStatus?: string | null;
  requestCode?: string | null;
  status: 'HOLDING' | 'OVERDUE' | 'RETURNED' | 'UNKNOWN';
  heldDays: number | null;
  lateDays: number | null;
}

/**
 * Lịch sử máy này từng ai mượn.
 *
 * BE tự lọc theo quyền người gọi: thành viên thường chỉ nhận về lượt mượn của chính mình,
 * ADMIN/quản lý kho nhận toàn bộ. FE không tự lọc lại — lọc hai nơi là sớm muộn lệch nhau.
 */
export async function fetchAssetBorrowHistory(assetId: string) {
  const { data } = await apiClient.get<AssetBorrowHistoryRow[]>(
    `/mems/assets/${encodeURIComponent(assetId)}/borrow-history`,
  );
  return data;
}

export interface BorrowLogRow extends AssetBorrowHistoryRow {
  assetId: string;
  assetCode: string;
}

export interface BorrowLogResponse {
  rows: BorrowLogRow[];
  total: number;
  page: number;
  pageSize: number;
}

/** Nhật ký toàn bộ lượt mượn của kho. BE chặn bằng @Roles — chỉ ADMIN/quản lý kho gọi được. */
export async function fetchBorrowHistoryLog(query: Record<string, string | number>) {
  const { data } = await apiClient.get<BorrowLogResponse>('/mems/borrow-history', { params: query });
  return data;
}

/**
 * Huỷ phiếu chưa giao máy.
 *
 * Khác Từ chối: từ chối là quản lý kho nói "không cho mượn", huỷ là người mượn nói "tôi không
 * cần nữa". BE chốt quyền — chủ phiếu huỷ được khi phiếu chưa duyệt, quản lý kho huỷ được tới
 * trước lúc bàn giao.
 */
export async function cancelRequest(id: string) {
  const { data } = await apiClient.post(`/mems/requests/${id}/cancel`);
  return data as BorrowRequest;
}

/** Xoá (ẩn khỏi nhật ký) phiếu đã khép lại — chỉ Leader Team Media và Admin. BE xoá mềm. */
export async function deleteRequest(id: string) {
  const { data } = await apiClient.delete(`/mems/requests/${id}`);
  return data as { id: string; request_code: string; deleted: true };
}

export async function reportIncident(
  requestId: string,
  payload: { assetId: string; kind: 'CONDITION_WORSENED' | 'MISSING_ACCESSORY'; description: string; photoIds?: string[] },
) {
  const { data } = await apiClient.post<RequestIncidentItem>(`/mems/requests/${requestId}/incidents`, payload);
  return data;
}

export async function requestExtension(requestId: string, payload: { toTime: string; reason: string }) {
  const { data } = await apiClient.post<RequestExtensionInfo>(`/mems/requests/${requestId}/extensions`, payload);
  return data;
}

export async function decideExtension(
  requestId: string,
  payload: { decision: 'APPROVED' | 'REJECTED'; reason?: string },
) {
  const { data } = await apiClient.post<RequestExtensionInfo>(`/mems/requests/${requestId}/extensions/decision`, payload);
  return data;
}

export interface ReturnAlertItem {
  id: string;
  request_code: string;
  owner_id: string;
  owner_name: string;
  project: string;
  place: string;
  from_time: string;
  to_time: string;
  status: string;
}

export interface UpcomingReturnsAlerts {
  overdue: Array<ReturnAlertItem & { overdue_minutes: number }>;
  expiringSoon: Array<ReturnAlertItem & { remaining_minutes: number }>;
}

export async function fetchUpcomingReturnsAlerts() {
  const { data } = await apiClient.get<UpcomingReturnsAlerts>('/mems/return-alerts');
  return data;
}

export type IncidentResolution = 'UNDER_REVIEW' | 'RESOLVED' | 'WRITTEN_OFF';

export async function resolveIncident(incidentId: string, payload: { status: IncidentResolution; note?: string }) {
  const { data } = await apiClient.patch<RequestIncidentItem>(`/mems/incidents/${incidentId}`, payload);
  return data;
}
