"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { AiVideoStats } from "@/types/task-auto";

export interface LeaderDashboardMember {
  user_id: string;
  full_name: string;
  email: string;
  pending: number;
  in_progress: number;
  submitted: number;
  approved: number;
  /** Số video AI đã duyệt trong kỳ. */
  ai_approved?: number;
  kpi_completed: number;
  kpi_target: number;
  kpi_content_new: number;
  kpi_product_gmv: number;
  /** Mục tiêu KPI ngày (set tay, chưa set → số task có deadline ngày đó) của ngày đang xem — tab
   * ngày chọn khoảng nhiều ngày (pin_traffic_month) thì cộng từng ngày trong khoảng. */
  kpi_day_target: number;
  /** Số task đã duyệt có deadline trong ngày/khoảng đang xem — "hiện tại" của KPI ngày. */
  kpi_day_completed: number;
  /** Tổng traffic tự báo cáo hằng ngày, cộng dồn trong tháng hiện tại. Chưa có KPI/mục tiêu traffic. */
  traffic_month: number;
  /** Tổng doanh thu tự báo cáo hằng ngày, cộng dồn trong tháng hiện tại. Chưa có KPI/mục tiêu doanh thu. */
  revenue_month: number;
  is_editor: boolean;
  /** true = member này hiển thị dạng card content creator (KPI ngày/tháng tính theo số content,
   * ô "Traffic" đổi thành content_collected_month/content_original_month). */
  is_content_creator: boolean;
  content_collected_month: number;
  content_original_month: number;
  /** Số content đã được leader/admin/manager duyệt vào kho team trong tháng. */
  content_approved_month: number;
}

export interface LeaderTaskDashboard {
  scope: "team" | "global" | "personal";
  team: { id: string; name: string; member_count: number } | null;
  tasks: Record<string, number>;
  members: LeaderDashboardMember[];
  total_orders?: number;
  kpi: {
    month: string;
    total_target: number;
    completed: number;
    content_new: number;
    product_gmv: number;
  } | null;
  /** Số video (task đã duyệt) trong tháng của cả team, gộp theo tuyến nội dung A1-A5. */
  video_by_line: { line: string; count: number }[];
  /** Số video (task đã duyệt) trong tháng của cả team, gộp theo dòng sản phẩm (GMV/Traffic/Profit). */
  product_by_category: { category: string; count: number }[];
  content_by_classification: { classification: string; count: number }[];
  ai_video?: AiVideoStats;
}

export interface LeaderTaskDashboardParams {
  month?: string;
  dateFrom?: string;
  dateTo?: string;
  pinTrafficMonth?: boolean;
}

/**
 * Task thật (task-auto) của team do leader hiện tại đang lead — BE tự khoá theo JWT, không cần truyền team.
 * `month` ("YYYY-MM") lọc báo cáo theo tháng — bỏ trống thì BE mặc định về tháng hiện tại.
 */
export function useLeaderTaskDashboard(params: LeaderTaskDashboardParams) {
  return useQuery({
    queryKey: [
      "leaderTaskDashboard",
      params.month,
      params.dateFrom,
      params.dateTo,
      params.pinTrafficMonth ?? false,
    ],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<LeaderTaskDashboard>("/task-auto/dashboard", {
        params: {
          month: params.month,
          date_from: params.dateFrom,
          date_to: params.dateTo,
          ...(params.pinTrafficMonth ? { pin_traffic_month: 1 } : {}),
        },
        signal,
      });
      return data;
    },
    staleTime: 60 * 1000,
    // Giữ data tháng cũ trên màn hình khi đổi tháng, tránh nháy về spinner/màn hình trống.
    placeholderData: keepPreviousData,
  });
}
