// ─────────────────────────────────────────────
//  TASK AUTO MODULE — TypeScript Types
//  Matches AutomationGenVideo_BE Prisma schema
// ─────────────────────────────────────────────

export type TaskStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'

export type TaskTypeValue = 'AUTO' | 'EXTRA'
export type ContentUsageStatus = 'AVAILABLE' | 'IN_TASK' | 'USED' | 'ARCHIVED'
export type ContentMarket = 'VIETNAM' | 'INDONESIA' | 'JAPAN' | 'THAILAND'
export type TeamMarket = 'GLOBAL' | 'VIETNAM' | 'INDONESIA' | 'JAPAN' | 'THAILAND'
export type TeamKind = 'PRODUCTION' | 'CONTENT'
export type ContentOrigin = 'COLLECTED' | 'SELF_CREATED'
export type SourceType = 'PRODUCT_STOCK' | 'COLLECTED' | 'OUTRO' | 'WORKSHOP' | 'HUYK'
export type KpiAllocationType = 'CONTENT_LINE' | 'PRODUCT_LINE'
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

// ── User Basic ──────────────────────────────────

export interface UserBasic {
  id: string
  full_name: string
  email: string
  image_url?: string | null
  roles?: string[]
  is_active?: boolean
}

// ── Teams ───────────────────────────────────────

export interface Team {
  id: string
  name: string
  leader_id: string | null
  brand_type: BrandType
  market: TeamMarket
  team_kind: TeamKind
  /** Dự án HRM tương ứng — có giá trị thì tên + thành viên do đồng bộ HRM quyết định. */
  hrm_project_id: string | null
  is_active: boolean
  /** Webhook bot Lark riêng của team — null = chưa cấu hình, thông báo "cần duyệt" của team này chỉ đi vào webhook chung. */
  lark_webhook_url: string | null
  /** BE không bao giờ trả secret thật (write-only, giống mật khẩu) — chỉ báo đã đặt hay chưa. */
  lark_webhook_secret_set: boolean
  created_at: string
  updated_at: string
  leader?: UserBasic | null
  members?: TeamMember[]
  _count?: { tasks: number; members: number }
}

export type HrmMemberKind = 'CONTENT' | 'EDITOR'

export interface HrmSyncMember {
  user_id: string | null
  hrm_employee_id: string | null
  full_name: string
  email: string | null
  kind: HrmMemberKind | null
  inactive?: boolean
}

export type HrmProjectLinkStatus = 'LINKED' | 'CHOSEN' | 'SUGGESTED' | 'NEW' | 'SKIP'

export interface HrmSyncProjectPlan {
  project_id: string
  project_name: string
  status: HrmProjectLinkStatus
  team_id: string | null
  team_name: string | null
  rename: boolean
  rename_conflict: boolean
  add: HrmSyncMember[]
  remove: HrmSyncMember[]
  keep: HrmSyncMember[]
  flag_updates: { user_id: string; is_content_creator: boolean }[]
}

export interface HrmSyncPlan {
  projects: HrmSyncProjectPlan[]
  accounts_to_create: (HrmSyncMember & {
    email: string
    hrm_employee_id: string
    possible_matches: { user_id: string; full_name: string; email: string }[]
  })[]
  user_links: { user_id: string; hrm_employee_id: string }[]
  editor_approvals: string[]
  skipped: { hrm_employee_id: string; full_name: string; email: string | null; reason: string }[]
  errors: string[]
}

export interface HrmSyncResult {
  teams_created: number
  teams_linked: number
  teams_renamed: number
  members_added: number
  members_removed: number
  accounts_created: number
  editors_approved: number
  skipped: HrmSyncPlan['skipped']
}

/** links: project_id → team_id | 'NEW' | 'SKIP'; accounts: hrm_employee_id → user_id có sẵn */
export interface HrmSyncChoices {
  links: Record<string, string>
  accounts: Record<string, string>
}

export interface TeamMember {
  id: string
  team_id: string
  user_id: string
  /** Đánh dấu thành viên là content creator của team này — không loại trừ editor, không giới hạn số lượng. */
  is_content_creator: boolean
  joined_at: string
  user?: UserBasic
  team?: Pick<Team, 'id' | 'name'>
}

// ── Team Products (standalone — không reference bảng products) ──────────────

export interface TeamProduct {
  id: string
  team_id: string
  // Inline product data (null khi record là FK-reference từ kho editor)
  sku: string | null
  name: string | null
  brand_type: BrandType
  image_url: string | null
  image_urls: string[]
  price: string | null
  market: string | null
  price_segment: string | null
  priority_score: number
  /** Chỉ tiêu video của sản phẩm trong tháng đang truy vấn; 0 = chia đều ở lane sau */
  monthly_target: number
  assigned_this_month: number
  remaining_this_month: number | null
  material_id: string | null
  product_line_id: string | null
  classification_id: string | null
  is_active: boolean
  /** null = tạo mới từ team; có giá trị = copy từ kho tổng */
  source_product_id: string | null
  /** có giá trị = đẩy từ kho cá nhân (FK reference) */
  source_editor_product_id: string | null
  /** có giá trị = được leader kéo về từ kho tổng (OMS) — dùng để "Làm mới từ OMS" */
  oms_product_id: string | null
  oms_variant_id: string | null
  added_by_id: string
  added_at: string
  updated_at: string
  // Relations
  material?: { id: string; name: string } | null
  product_line?: { id: string; name: string } | null
  classification?: { id: string; name: string } | null
  added_by?: Pick<UserBasic, 'id' | 'full_name'>
  source_editor_product?: {
    id: string; sku: string; name: string
    image_url: string | null; image_urls: string[]
    price: string | null; market: string | null; price_segment: string | null
    priority_score: number
    material_id: string | null; product_line_id: string | null
    classification_id: string | null
    brand_type: BrandType; is_active: boolean
  } | null
}

// ── Team Contents (standalone — không reference bảng contents) ──────────────

export interface TeamContent {
  id: string
  team_id: string
  // Inline content data (null khi record là FK-reference từ kho editor)
  brand_type: BrandType
  market: string | null
  /** Mã content (business code), unique toàn hệ thống */
  code: string | null
  title: string | null
  body: string | null
  script: string | null
  file_content_url: string | null
  voice_url: string | null
  content_line_id: string | null
  classification_id: string | null
  status: ContentUsageStatus | null
  /** null = tạo mới từ team; có giá trị = copy từ kho tổng */
  source_content_id: string | null
  /** có giá trị = đẩy từ kho cá nhân (FK reference) */
  source_editor_content_id: string | null
  /** Sưu tầm hay tự nghĩ — content creator tự chọn khi thêm; null cho content không do content creator thêm. */
  origin: ContentOrigin | null
  added_by_id: string
  added_at: string
  updated_at: string
  // Relations
  content_line?: { id: string; name: string } | null
  classification?: { id: string; name: string } | null
  added_by?: Pick<UserBasic, 'id' | 'full_name'>
  source_editor_content?: {
    id: string; code: string | null; title: string | null; body: string | null; script: string | null
    file_content_url: string | null; voice_url: string | null
    content_line_id: string | null; classification_id: string | null; brand_type: BrandType
    market: string | null; status: ContentUsageStatus | null
    content_line?: { id: string; name: string } | null
    classification?: { id: string; name: string } | null
  } | null
  /** tasks = "số lần được làm". */
  _count?: { tasks?: number }
}

// ── Editor Approvals ────────────────────────────

export interface EditorApproval {
  id: string
  user_id: string
  status: ApprovalStatus
  approved_by_id: string | null
  approved_at: string | null
  note: string | null
  created_at: string
  user?: UserBasic
  approved_by?: UserBasic | null
}

// ── KPI ─────────────────────────────────────────

export interface TeamKpi {
  id: string
  team_id: string
  month: string
  note: string | null
  created_by_id: string
  created_at: string
  updated_at: string
  team?: Pick<Team, 'id' | 'name'>
  created_by?: UserBasic
  allocations?: TeamKpiAllocation[]
}

export interface TeamKpiAllocation {
  id: string
  team_kpi_id: string
  type: KpiAllocationType
  content_line_id: string | null
  product_line_id: string | null
  percent: number
  content_line?: ContentLine | null
  product_line?: ProductLine | null
}

export interface EditorKpi {
  id: string
  user_id: string
  team_id?: string | null
  month: string
  // ── Video production (Số video sản xuất đạt tiêu chuẩn) ──
  total_target: number    // Tổng video sản xuất (drives auto-assign)
  // ── Content ──
  kpi_extra: number       // KPI sáng tạo (chỉ thông báo)
  content_new: number
  content_paast_analyzed: number
  content_win_cover: number
  // ── Product ── (product_planned = SP GMV, product_win_collect = SP Traffic, product_profit = SP Profit)
  product_gmv: number
  product_traffic: number
  product_profit: number
  product_collect_test_win: number
  set_by_id: string
  created_at: string
  updated_at: string
  user?: UserBasic
  set_by?: UserBasic
  team?: { id: string; name: string }
  allocations?: EditorKpiAllocation[]
  total_actual?: number
  content_new_actual?: number
  paast_analyzed_actual?: number
  content_win_cover_actual?: number
  product_gmv_actual?: number
  product_traffic_actual?: number
  product_profit_actual?: number
  product_collect_test_win_actual?: number
}

export interface EditorKpiAllocation {
  id: string
  editor_kpi_id: string
  type: KpiAllocationType
  content_line_id: string | null
  product_line_id: string | null
  quantity: number
  content_line?: ContentLine | null
  product_line?: ProductLine | null
}

export type PerformanceGoalType = 'KPI' | 'OKR'
export type PerformanceGoalMetricType = 'NUMBER' | 'PERCENT' | 'BOOLEAN'
export type PerformanceGoalDirection = 'AT_LEAST' | 'AT_MOST'
export type PerformanceGoalStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

export interface PerformanceKpiGroup {
  id: string
  team_id: string | null
  code: string
  name: string
  description: string | null
  color: 'ORANGE' | 'GREEN' | 'PURPLE' | 'BLUE' | 'SLATE' | 'AMBER' | 'ROSE'
  icon: 'VIDEO' | 'FILE_TEXT' | 'PACKAGE' | 'TARGET'
  sort_order: number
  is_system: boolean
  is_active: boolean
  archived_at?: string | null
  created_at?: string
  updated_at?: string
  team?: Pick<Team, 'id' | 'name'> | null
  created_by?: Pick<UserBasic, 'id' | 'full_name'> | null
  _count?: { goals: number }
}

export interface PerformanceGoal {
  id: string
  user_id: string
  team_id: string
  month: string
  type: PerformanceGoalType
  kpi_group_id: string | null
  kpi_group: PerformanceKpiGroup | null
  title: string
  description: string | null
  metric_type: PerformanceGoalMetricType
  unit: string | null
  direction: PerformanceGoalDirection
  target_value: number
  actual_system: number | null
  actual_manual: number | null
  actual_final: number | null
  pass_threshold_pct: number
  progress_pct: number | null
  progress_pct_for_overall: number
  passed: boolean
  status: PerformanceGoalStatus
  revision: number
  set_by_id: string
  archived_at: string | null
  created_at: string
  updated_at: string
  user: UserBasic & { employee_id?: string | null }
  team: Pick<Team, 'id' | 'name' | 'leader_id'>
  set_by: Pick<UserBasic, 'id' | 'full_name'>
}

export interface PerformanceGoalListResponse {
  month: string
  records: PerformanceGoal[]
  summary: {
    total_items: number
    passed_items: number
    missing_actual_items: number
    overall_progress_pct: number | null
    overall_passed: boolean
  }
  summaries?: Record<PerformanceGoalType, PerformanceGoalListResponse['summary']>
  kpi_groups?: Array<{ group: PerformanceKpiGroup } & PerformanceGoalListResponse['summary']>
}

export interface PerformanceGoalHistory {
  id: string
  goal_id: string
  revision: number
  action: 'CREATE' | 'UPDATE' | 'ARCHIVE'
  change_reason: string | null
  previous_data: Record<string, unknown> | null
  next_data: Record<string, unknown>
  changed_by_id: string | null
  changed_by: Pick<UserBasic, 'id' | 'full_name'> | null
  created_at: string
}

// ── Editor Daily KPI (KPI ngày set tay, từng ngày một con số) ──

export interface EditorDailyKpi {
  id: string
  user_id: string
  team_id: string
  date: string            // ISO — ngày áp dụng (DATE, UTC midnight)
  target: number          // 0 = chưa set → BE fallback logic cũ
  note: string | null
  set_by_id: string
  created_at: string
  updated_at: string
  user?: UserBasic
  set_by?: UserBasic
  team?: { id: string; name: string }
}

// ── Content Creator Daily KPI (KPI ngày set tay, từng ngày một con số) ──

export interface ContentCreatorDailyKpi {
  id: string
  user_id: string
  team_id: string
  date: string            // ISO — ngày áp dụng (DATE, UTC midnight)
  target: number          // 0 = chưa set
  note: string | null
  set_by_id: string
  created_at: string
  updated_at: string
  user?: UserBasic
  set_by?: UserBasic
  team?: { id: string; name: string }
}

// ── Content Creator KPI (target tháng thủ công cho content creator) ──

export interface ContentCreatorKpi {
  id: string
  user_id: string
  team_id: string
  month: string
  content_target: number      // Target số content sưu tầm/tạo mới trong tháng; 0 = chưa set
  translation_target: number  // Target số bản dịch trong tháng; 0 = chưa set
  note: string | null
  set_by_id: string
  created_at: string
  updated_at: string
  user?: UserBasic
  set_by?: UserBasic
  team?: { id: string; name: string }
}

/** 1 video/task được tạo từ content của 1 content creator — dùng trong báo cáo tự tính. */
export interface ContentCreatorReportVideo {
  task_id: string
  status: TaskStatus
  content_id: string
  content_code: string | null
  content_title: string | null
  editor: Pick<UserBasic, 'id' | 'full_name'> | null
  published_links: PublishedLink[] | null
}

/** 1 dòng báo cáo tự tính theo content creator — trả về từ GET /kpi/content-creators/report. */
export interface ContentCreatorReportRow {
  user_id: string
  user: Pick<UserBasic, 'id' | 'full_name'> | null
  content_collected: number
  translations_count: number
  videos_made: number
  videos: ContentCreatorReportVideo[]
}

/** Trạng thái Content Win/Fail tự tính — "win" khi có ít nhất 1 link bài đăng bất kỳ (Facebook /
 * YouTube / Instagram) đạt > 10.000 view, "fail" khi có số liệu nhưng không link nào vượt ngưỡng,
 * "pending" khi chưa có link nào cào được số liệu thành công. */
export type WinFailStatus = 'win' | 'fail' | 'pending'

/** 1 content/video được gắn task, kèm phân loại win/fail tự tính. */
export interface ContentWinFailVideo {
  task_id: string
  content_title: string | null
  content_code: string | null
  /** Phân loại HIỆN TẠI của content gắn task — null khi chưa phân loại / task không gắn content. */
  classification: { id: string; name: string } | null
  published_links: PublishedLink[] | null
  win_status_auto: WinFailStatus
  /** View của link cao nhất trong số link đã cào thành công (0 khi pending). */
  views_auto: number
}

/** 1 dòng win/fail theo người — MỘT cơ chế duy nhất cho mọi thành viên team (không phân biệt
 * content creator/editor): "content được gắn task trong kỳ". Trả về từ GET /kpi/content-win-fail.
 * Chỉ số MỚI, tự tính, tách biệt EditorKpi.video_win/fail (nhập tay). */
export interface ContentWinFailPersonRow {
  user_id: string
  user: Pick<UserBasic, 'id' | 'full_name'> | null
  win: number
  fail: number
  pending: number
  videos: ContentWinFailVideo[]
}

/** Win/fail theo phân loại content — `classification_id` null = "Chưa phân loại" (lọc bằng 'none'). */
export interface ContentWinFailClassificationRow {
  classification_id: string | null
  classification: string
  win: number
  fail: number
  pending: number
}

export interface ContentWinFailStats {
  by_member: ContentWinFailPersonRow[]
  totals: { win: number; fail: number; pending: number }
  /** Đếm trên MỌI phân loại (trước khi lọc classification_id) — đủ ô lọc dù đang lọc 1 phân loại. */
  by_classification: ContentWinFailClassificationRow[]
}

// ── Team Push Request (duyệt đẩy kho cá nhân → kho team) ──

export interface TaskContentApproval {
  id: string
  task_id: string
  status: ApprovalStatus
  content: string
  requested_by_id: string
  reviewed_by_id: string | null
  reviewed_at: string | null
  reject_reason: string | null
  created_at: string
  requested_by?: UserBasic
  reviewed_by?: UserBasic | null
  // Chỉ có khi lấy qua getContentApprovals() (tab "Content chờ duyệt") — dùng để hiển thị
  // tiêu đề/team/người làm mà không cần gọi thêm request riêng cho từng dòng.
  task?: {
    id: string
    deadline: string | null
    team?: { id: string; name: string } | null
    assignee?: { id: string; full_name: string } | null
    content?: {
      title: string | null
      source_team_content?: { title: string | null; source_editor_content?: { title: string | null } | null } | null
    } | null
    editor_content?: { title: string | null } | null
    team_content?: {
      title: string | null
      source_editor_content?: { title: string | null } | null
    } | null
  }
}

export interface ContentApprovalsQuery {
  status?: ApprovalStatus | ''
  team_id?: string
  assignee_id?: string
  search?: string
  content_line_id?: string
  product_line_id?: string
  /** Khoảng ngày gửi yêu cầu duyệt (YYYY-MM-DD, giờ VN) */
  date_from?: string
  date_to?: string
  page?: number
  limit?: number
}

export interface TeamPushRequest {
  id: string
  team_id: string
  type: 'PRODUCT' | 'CONTENT'
  editor_product_id: string | null
  editor_content_id: string | null
  requested_by_id: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewed_by_id: string | null
  reviewed_at: string | null
  note: string | null
  created_at: string
  team?: { id: string; name: string; leader_id: string | null }
  requested_by?: UserBasic
  reviewed_by?: UserBasic | null
  editor_product?: (Product & { product_line?: ProductLine | null }) | null
  editor_content?: (Content & { content_line?: ContentLine | null }) | null
}

// ── Catalog ─────────────────────────────────────

export interface ContentLine {
  id: string
  name: string
  /** A1 | A2 | A3 | A4 | A5 — phân loại tuyến nội dung */
  a_type?: string | null
  _count?: { contents: number; tasks: number }
}

export interface ProductLine {
  id: string
  name: string
  /** TRAFFIC | GMV | PROFIT — phân loại dòng sản phẩm */
  video_category?: string | null
  _count?: { products: number }
}

export interface Material {
  id: string
  name: string
  _count?: { products: number }
}

export interface ProductClassification {
  id: string
  name: string
  _count?: { products: number }
}

export interface ContentClassification {
  id: string
  name: string
  _count?: { contents: number }
}

export interface Product {
  id: string
  sku: string
  name: string
  brand_type: BrandType
  image_url: string | null
  image_urls: string[]
  price: string | null
  market: string | null
  price_segment: string | null
  priority_score: number
  material_id: string | null
  product_line_id: string | null
  classification_id: string | null
  /** null = kho chung; có giá trị = sản phẩm riêng của editor */
  user_id: string | null
  /** Có khi response là EditorProduct/TeamProduct — global Product.id để gắn vào Task */
  source_product_id?: string | null
  added_by_id: string
  lark_record_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  material?: Material | null
  product_line?: ProductLine | null
  classification?: ProductClassification | null
  owner_user?: Pick<UserBasic, 'id' | 'full_name'> | null
  added_by?: UserBasic
  _count?: { contents: number; tasks: number }
  source_team_product_id?: string | null
  source_team_product?: {
    id: string; sku: string | null; name: string | null; image_url: string | null; image_urls: string[]
    price: string | null; market: string | null; price_segment: string | null; priority_score: number
    material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null
    classification?: { id: string; name: string } | null
    source_editor_product?: {
      id: string; sku: string | null; name: string | null; image_url: string | null; image_urls: string[]
      price: string | null; market: string | null; price_segment: string | null; priority_score: number
      material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null
      classification?: { id: string; name: string } | null
    } | null
  } | null
}

// ── OMS Integration (kho tổng — proxy trực tiếp từ hệ thống OMS ngoài) ──────────

export interface OmsProductSummary {
  id: string
  alias: string
  name: string
  image_url: string | null
  default_sku: string
  skus: string[]
  variant_count: number
  matched_sku: string | null
  vendor: string | null
  product_type: string | null
  unit: string | null
  tags: string[]
  price_from: number
  is_published: boolean
}

export interface OmsProductListResponse {
  data: OmsProductSummary[]
  total: number
  page: number
  page_size: number
}

export interface OmsProductVariant {
  id: string
  sku: string
  barcode: string | null
  price: number
  compare_at_price: number | null
  cost: number | null
  image_url: string | null
  enabled: boolean
  option_values: string[]
}

export interface OmsProductImage {
  id: string
  url: string
  position: number
  is_primary: boolean
}

export interface OmsProductDetail {
  id: string
  alias: string
  name: string
  vendor: string | null
  product_type: string | null
  tags: string[]
  is_published: boolean
  image_url: string | null
  images: OmsProductImage[]
  variants: OmsProductVariant[]
  category_ids: string[]
  created_at: string
  updated_at: string
}

export interface OmsProductQuery {
  q?: string
  page?: number
  page_size?: number
  is_published?: boolean
  category_id?: string
}

export interface Content {
  id: string
  brand_type: BrandType
  market: string
  /** Mã content (business code), unique toàn hệ thống */
  code: string | null
  title: string | null
  body: string | null
  script: string | null
  file_content_url: string | null
  voice_url: string | null
  voice_id: string | null
  content_line_id: string | null
  classification_id: string | null
  /** null = kho chung; có giá trị = content riêng của editor */
  user_id: string | null
  /** Có khi response là EditorContent/TeamContent — global Content.id để gắn vào Task */
  source_content_id?: string | null
  status: ContentUsageStatus
  view_count: string
  approved_content_id: string | null
  added_by_id: string
  lark_record_id: string | null
  /** Link bài đăng minh chứng (view cao nhất & > ngưỡng) khi content này được tự đẩy lên kho tổng
   * do đạt content-win. NULL nếu không phải content-win tự đẩy; undefined nếu endpoint không trả. */
  win_video_url?: string | null
  win_video_views?: string | null
  win_video_platform?: string | null
  won_at?: string | null
  created_at: string
  updated_at: string
  content_line?: ContentLine | null
  classification?: ContentClassification | null
  owner_user?: Pick<UserBasic, 'id' | 'full_name'> | null
  added_by?: UserBasic
  source_team_content_id?: string | null
  source_team_content?: {
    id: string; code: string | null; title: string | null; market: string | null; script: string | null; body: string | null
    file_content_url: string | null; voice_url: string | null
    content_line?: ContentLine | null
    classification?: { id: string; name: string } | null
    source_editor_content?: {
      id: string; code: string | null; title: string | null; market: string | null; script: string | null; body: string | null
      file_content_url: string | null; voice_url: string | null
      content_line?: ContentLine | null
      classification?: { id: string; name: string } | null
    } | null
  } | null
  translations?: ContentTranslation[]
  /** tasks = "số lần được làm". */
  _count?: { translations?: number; tasks?: number }
}

// ── Content Translations (bản dịch content theo thị trường) ────────────

export interface ContentTranslation {
  id: string
  content_id: string
  market: string
  title: string | null
  body: string | null
  script: string | null
  translated_by_id: string
  translated_by?: Pick<UserBasic, 'id' | 'full_name'>
  created_at: string
  updated_at: string
}

export interface Source {
  id: string
  brand_type: BrandType
  type: SourceType
  name: string
  link: string | null
  nas_link?: string | null
  code: string | null
  product_id: string | null
  editor_product_id?: string | null
  /** null = không thuộc editor; có giá trị = source riêng của editor */
  user_id: string | null
  added_by_id: string
  lark_record_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  product?: Pick<Product, 'id' | 'sku' | 'name'> | null
  editor_product?: Pick<Product, 'id' | 'name'> | null
  owner_user?: UserBasic | null
  added_by?: UserBasic
  source_team_source_id?: string | null
  source_team_source?: {
    id: string; type: SourceType | null; name: string | null; link: string | null; nas_link?: string | null; code?: string | null; is_active?: boolean
    source_editor_source?: { id: string; type: SourceType; name: string; link: string; nas_link?: string | null; code?: string | null; is_active?: boolean } | null
  } | null
  /** Team đã đặt hàng source này (nếu có) */
  ordered_team_id?: string | null
  ordered_team?: Pick<Team, 'id' | 'name'> | null
  /** Chỉ dùng khi gửi payload tạo/sửa; gửi null để gỡ khỏi kho team */
  team_id?: string | null
}

export interface TeamSource {
  id: string
  team_id: string
  brand_type: BrandType
  // nullable khi record là FK-reference từ kho editor
  type: SourceType | null
  name: string | null
  link: string | null
  nas_link?: string | null
  code: string | null
  product_id: string | null
  team_product_id: string | null
  /** null = tạo mới từ team; có giá trị = copy từ source gốc trong kho tổng */
  source_source_id: string | null
  /** có giá trị = đẩy từ kho cá nhân (FK reference) */
  source_editor_source_id: string | null
  added_by_id: string
  is_active: boolean
  added_at: string
  updated_at: string
  product?: Pick<Product, 'id' | 'sku' | 'name'> | null
  editor_product?: Pick<Product, 'id' | 'name'> | null
  team_product?: Pick<TeamProduct, 'id' | 'sku' | 'name'> | null
  source_source?: Pick<Source, 'id' | 'name'> | null
  added_by?: UserBasic
  source_editor_source?: {
    id: string; type: SourceType; name: string; link: string
    nas_link: string | null; code: string | null
    brand_type: BrandType; is_active: boolean
    product_id: string | null; editor_product_id: string | null
  } | null
}

// ── Tasks ────────────────────────────────────────

export interface PublishedLinkStats {
  views: number
  likes: number
  comments: number
  shares: number
  status: 'success' | 'failed' | 'unsupported'
  fetched_at: string
  error?: string
}

export interface PublishedLink {
  id: string
  /** Tên nền tảng tự do; "FACEBOOK"/"TIKTOK"/"INSTAGRAM"/"YOUTUBE" được nhận icon thương hiệu, còn lại dùng icon mặc định */
  platform: string
  url: string
  /** Số liệu tương tác do BE tự kéo — hiện hỗ trợ Facebook + Instagram (kênh nội bộ) và YouTube, platform khác có status 'unsupported' */
  stats?: PublishedLinkStats | null
}

export interface Task {
  id: string
  team_id: string
  content_id: string | null
  editor_content_id: string | null
  team_content_id: string | null
  product_id: string | null
  editor_product_id: string | null
  team_product_id: string | null
  /** Chọn trực tiếp từ kho tổng (OMS) nhưng task đang PENDING (chưa có assignee) — tạm giữ,
   *  materialize thành editor_product_id lúc gán assignee. Null sau khi đã materialize. */
  oms_product_id?: string | null
  oms_variant_id?: string | null
  content_line_id: string | null
  product_line_id?: string | null
  /** true = task đẩy SP theo kế hoạch (SP kho team) — luôn đi kèm task_type AUTO */
  is_product_push?: boolean
  is_ai_video?: boolean
  source_outro_id:             string | null
  source_extra_id:             string | null
  source_workshop_id:          string | null
  source_huyk_id:              string | null
  editor_source_outro_id:      string | null
  editor_source_extra_id:      string | null
  editor_source_workshop_id:   string | null
  editor_source_huyk_id:       string | null
  team_source_outro_id:        string | null
  team_source_extra_id:        string | null
  team_source_workshop_id:     string | null
  team_source_huyk_id:         string | null
  status: TaskStatus
  assignee_id: string | null
  /** Ai đã set assignee_id (leader/admin/manager giao tay); null nếu assignee tự nhận task hoặc chưa có assignee */
  assigned_by_id: string | null
  assigned_at: string | null
  deadline: string | null
  /** AUTO = task đẩy SP theo kế hoạch (không cho sửa) · EXTRA = task sáng tạo, gồm cả lane sáng tạo của auto-assign lẫn tạo tay (cho sửa) */
  task_type: TaskTypeValue
  run_id: string | null
  result_url: string | null
  published_links?: PublishedLink[] | null
  submitted_at: string | null
  reviewed_by_id: string | null
  reviewed_at: string | null
  reject_reason: string | null
  lark_record_id: string | null
  created_at: string
  updated_at: string
  // Relations
  team?: Pick<Team, 'id' | 'name' | 'market' | 'brand_type'> & { auto_task_delete_enabled?: boolean }
  content?: Pick<Content, 'id' | 'code' | 'title' | 'script' | 'file_content_url' | 'market'> & {
    content_line?: ContentLine | null
    source_team_content?: {
      id: string; code?: string | null; title?: string | null; market?: string | null; script?: string | null; body?: string | null
      file_content_url?: string | null; voice_url?: string | null; content_line?: ContentLine | null
      source_editor_content?: { id: string; code?: string | null; title?: string | null; market?: string | null; script?: string | null; body?: string | null; file_content_url?: string | null; voice_url?: string | null; content_line?: ContentLine | null } | null
    } | null
  } | null
  team_content?: Pick<TeamContent, 'id' | 'code' | 'title' | 'script' | 'file_content_url' | 'market' | 'body' | 'voice_url'> & {
    content_line?: ContentLine | null
    source_editor_content?: { code?: string | null; title?: string | null; market?: string | null; script?: string | null; body?: string | null; file_content_url?: string | null; voice_url?: string | null; content_line?: ContentLine | null } | null
  } | null
  editor_content?: Pick<Content, 'id' | 'code' | 'title' | 'script' | 'file_content_url' | 'market' | 'body' | 'voice_url'> & { content_line?: ContentLine | null } | null
  product?: Pick<Product, 'id' | 'sku' | 'name' | 'image_url' | 'image_urls' | 'price' | 'market' | 'price_segment' | 'priority_score'> & {
    material?: { id: string; name: string } | null
    product_line?: { id: string; name: string } | null
    source_team_product?: {
      id: string; sku: string | null; name: string | null; image_url: string | null; image_urls?: string[] | null
      price?: any | null; market?: string | null; price_segment?: string | null; priority_score?: number | null
      material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null
      source_editor_product?: { sku: string | null; name: string | null; image_url: string | null; image_urls?: string[] | null; price?: any | null; market?: string | null; price_segment?: string | null; priority_score?: number | null; material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null } | null
    } | null
  } | null
  editor_product?: Pick<Product, 'id' | 'sku' | 'name' | 'image_url' | 'image_urls' | 'price' | 'market' | 'price_segment' | 'priority_score'> & { material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null } | null
  team_product?: Pick<TeamProduct, 'id' | 'sku' | 'name' | 'image_url' | 'image_urls' | 'price' | 'market' | 'price_segment' | 'priority_score'> & {
    material?: { id: string; name: string } | null
    product_line?: { id: string; name: string } | null
    source_editor_product?: { sku: string | null; name: string | null; image_url: string | null; image_urls?: string[] | null; price?: any | null; market?: string | null; price_segment?: string | null; priority_score?: number | null; material?: { id: string; name: string } | null; product_line?: { id: string; name: string } | null } | null
  } | null
  content_line?: ContentLine | null
  source_outro?:           ({ id: string; name: string | null; link: string | null; type: SourceType; nas_link?: string | null } & { source_team_source?: { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { id: string; name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null }) | null
  source_extra?:           ({ id: string; name: string | null; link: string | null; type: SourceType; nas_link?: string | null } & { source_team_source?: { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { id: string; name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null }) | null
  source_workshop?:        ({ id: string; name: string | null; link: string | null; type: SourceType; nas_link?: string | null } & { source_team_source?: { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { id: string; name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null }) | null
  source_huyk?:            ({ id: string; name: string | null; link: string | null; type: SourceType; nas_link?: string | null } & { source_team_source?: { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { id: string; name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null }) | null
  editor_source_outro?:    Pick<Source, 'id' | 'name' | 'link' | 'type' | 'nas_link'> | null
  editor_source_extra?:    Pick<Source, 'id' | 'name' | 'link' | 'type' | 'nas_link'> | null
  editor_source_workshop?: Pick<Source, 'id' | 'name' | 'link' | 'type' | 'nas_link'> | null
  editor_source_huyk?:     Pick<Source, 'id' | 'name' | 'link' | 'type' | 'nas_link'> | null
  team_source_outro?:      { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null
  team_source_extra?:      { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null
  team_source_workshop?:   { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null
  team_source_huyk?:       { id: string; name: string | null; link: string | null; type: SourceType | null; nas_link?: string | null; source_editor_source?: { name: string; link: string; type: SourceType; nas_link?: string | null } | null } | null
  assignee?: (UserBasic & { team_memberships?: { team_id: string; auto_task_delete_enabled: boolean }[] }) | null
  reviewed_by?: UserBasic | null
  pending_video?: TaskPendingVideo | null
  product_sources?: Source[]
}

export interface TaskPendingVideo {
  id: string
  task_id: string
  uploader_id: string
  filename: string
  originalname: string
  mimetype: string
  size: number
  url: string
  storage: string
  created_at: string
}

// ── Assignment Runs ─────────────────────────────

export interface AssignmentRun {
  id: string
  run_at: string
  status: string
  total_assigned: number
  total_skipped: number
  details: Record<string, unknown> | null
  error_msg: string | null
  finished_at: string | null
}

// ── Lịch sử thiếu task theo ngày ─────────────────

export type DailyTaskComplianceSource = 'AUTO_A4' | 'DAILY_PLAN'

/** Một tuyến của một người trong một ngày: số phải làm chốt lúc hết hạn, số hoàn thành tính theo task hiện tại. */
export interface DailyTaskComplianceLine {
  id: string
  source: DailyTaskComplianceSource
  expected_count: number
  completed_count: number
  missing_count: number
  deadline: string
  team: { id: string; name: string }
  content_line: { id: string; name: string }
}

/** Một dòng lịch sử = một người trong một ngày, gộp các tuyến bị thiếu. */
export interface ComplianceDayGroup {
  key: string
  work_date: string
  user: { id: string; full_name: string; email: string }
  teams: { id: string; name: string }[]
  expected_count: number
  completed_count: number
  missing_count: number
  lines: DailyTaskComplianceLine[]
}

export interface ComplianceHistoryQuery {
  from?: string
  to?: string
  team_id?: string
  user_id?: string
  page?: number
  limit?: number
}

export interface ComplianceHistoryResponse extends PaginatedResult<ComplianceDayGroup> {
  summary: {
    /** Số lượt người × ngày bị thiếu */
    person_days: number
    /** Số lượt tuyến bị thiếu */
    lines: number
    expected: number
    completed: number
    missing: number
  }
}

export interface ComplianceDayTask {
  id: string
  title: string | null
  product_name: string | null
  status: TaskStatus
  deadline: string | null
  submitted_at: string | null
  /** Nộp (hoặc được duyệt) trước hạn chót của tuyến */
  on_time: boolean
  has_link: boolean
  /** Đã nộp video và có link bài đăng — nộp bù sau hạn vẫn tính */
  completed: boolean
}

export interface ComplianceDayLine extends DailyTaskComplianceLine {
  evaluated_at: string
  /** Phần thiếu không ứng với task nào: kế hoạch tuyến = task chưa tạo, A4 = task đã huỷ/xoá */
  untracked_missing: number
  tasks: ComplianceDayTask[]
}

export interface ComplianceDayDetail {
  work_date: string
  user: { id: string; full_name: string; email: string }
  /** Tổng cả ngày, gồm cả tuyến đã đủ */
  summary: { expected: number; completed: number; missing: number }
  lines: ComplianceDayLine[]
}

// ── Auto-Assign Settings ────────────────────────

export interface AutoAssignSetting {
  id: number
  schedule_time: string
  timezone: string
  is_active: boolean
  /** Lập Kế hoạch ngày (chỉ tiêu + gợi ý content, không tạo task) cùng lượt chia task */
  daily_plan_enabled: boolean
  /** Tuyến nội dung lập Kế hoạch ngày */
  daily_plan_line_names: string[]
  /** Job khớp video ↔ task (cron 7:45 + nút Gắn link video) hỏi AI cho video luật chưa ghép được */
  video_match_ai_enabled: boolean
  updated_by: string | null
  updated_at: string
}

export interface TeamAutoAssignSetting {
  team_id: string
  team_name: string
  cooldown_days: number
  updated_by: string | null
  updated_at: string | null
}

export interface MemberAutoAssignSchedule {
  id: string
  user_id: string
  full_name: string
  email: string
  is_editor: boolean
  auto_assign_enabled: boolean
  auto_assign_weekdays: number[]
  /** Được tự xoá task chia tự động chưa nộp — chỉ có hiệu lực khi team bật */
  auto_task_delete_enabled: boolean
}

export interface TeamAutoAssignSchedules {
  id: string
  name: string
  /** Thành viên team được tự xoá task chia tự động chưa nộp (công tắc chính) */
  auto_task_delete_enabled: boolean
  members: MemberAutoAssignSchedule[]
}

// ── Kế hoạch ngày (tuyến không tự tạo task: A1/A2/A3/A5) ──

export type DailyPlanContentSource = 'editor' | 'team' | 'global'

export interface DailyPlanSuggestion {
  id: string
  kind: 'CONTENT' | 'WIN_VIDEO'
  rank: number
  /** Đã (hoặc đang) dùng để tạo task */
  used: boolean
  task: { id: string; status: TaskStatus } | null
  content: { source: DailyPlanContentSource; id: string; code: string | null; title: string | null; is_win: boolean; win_views: number | null } | null
  video: {
    platform: string | null
    post_id: string | null
    url: string | null
    caption: string | null
    thumbnail_url: string | null
    views: number | null
    published_at: string | null
    page_name: string | null
  } | null
}

export interface DailyPlan {
  id: string
  /** market: thị trường của team (VIETNAM/THAILAND/...) — mặc định bộ lọc thị trường khi tìm */
  team: { id: string; name: string; market: string }
  content_line: { id: string; name: string }
  /** Số video cần làm trong ngày kế hoạch */
  target: number
  /** Task tuyến này đã có hạn trong ngày kế hoạch (tính cả task tạo tay) */
  done: number
  remaining: number
  monthly_target: number
  deadline: string
  suggestions: DailyPlanSuggestion[]
}

/** 1 tuyến (của 1 team) cộng dồn mọi ngày có kế hoạch trong khoảng lọc */
export interface DailyPlanTotal {
  team: { id: string; name: string; market: string }
  content_line: { id: string; name: string }
  target: number
  done: number
  remaining: number
  /** Số ngày có kế hoạch tuyến này trong khoảng */
  days: number
}

export interface MyDailyPlans {
  /** Khoảng ngày BE đã áp dụng (null = không giới hạn đầu đó) */
  from: string | null
  to: string | null
  /** Có giá trị khi khoảng lọc đúng 1 ngày */
  plan_date: string | null
  /** Các ngày có kế hoạch trong khoảng, tăng dần */
  plan_dates: string[]
  /** Kế hoạch chi tiết kèm gợi ý — chỉ khi khoảng lọc đúng 1 ngày */
  plans: DailyPlan[]
  totals: DailyPlanTotal[]
}

export interface DailyPlanQuickCreateResult {
  created: { suggestion_id: string; task_id: string }[]
  failed: { suggestion_id: string; message: string }[]
}

export type DailyPlanSearchKind = 'content' | 'video'

/** vn = Việt Nam, global = mọi thị trường ngoài Việt Nam, all = không lọc */
export type DailyPlanSearchMarket = 'vn' | 'global' | 'all'

/** Content trong kho (cá nhân của mình / kho team / kho tổng) tìm được cho kế hoạch */
export interface DailyPlanSearchContent {
  source: DailyPlanContentSource
  id: string
  code: string | null
  title: string | null
  line: { id: string; name: string } | null
  /** VIETNAM / GLOBAL / THAILAND / JAPAN / INDONESIA */
  market: string
  is_win: boolean
  win_views: number | null
  /** Lần gần nhất chính mình làm content này (60 ngày) — vẫn cho tạo task */
  last_used_at: string | null
}

/** Video win Facebook (> 10K view) tìm được trên mọi kênh nội bộ */
export interface DailyPlanSearchVideo {
  platform: string
  post_id: string
  url: string
  caption: string | null
  thumbnail_url: string | null
  views: number
  published_at: string | null
  page_name: string | null
  /** Tuyến theo hashtag #A1..#A5 trong caption */
  line_name: string | null
  /** Đã lấy video này làm content kho cá nhân — tạo task sẽ dùng lại content đó */
  in_my_warehouse: boolean
}

export interface DailyPlanSearchResult<T> {
  items: T[]
  total: number
  has_more: boolean
  /** Bộ lọc thị trường BE đã áp (mặc định theo thị trường của team) */
  market: DailyPlanSearchMarket
}

export type DailyPlanSearchCreateBody = { kind: 'CONTENT'; source: DailyPlanContentSource; content_id: string } | { kind: 'WIN_VIDEO'; post_id: string }

// ── Webhook Lark chung (thông báo task/content cần duyệt) ──

export interface LarkWebhookGlobalSetting {
  webhook_url: string | null
  /** BE không bao giờ trả secret thật (write-only) — chỉ báo đã đặt hay chưa. */
  webhook_secret_set: boolean
  /** 'database' = đã cấu hình qua UI này; 'none' = chưa có gì, không gửi webhook chung. */
  source: 'database' | 'none'
}

// ── Notifications ───────────────────────────────

/** meta của Notification type=AUTO_ASSIGN_EMPTY_WAREHOUSE — xem warehouse-empty-notice.ts (BE) */
export interface EmptyWarehouseNoticeMeta {
  videosNeededToday: number
  productKpi: {
    planned: number
    pushedThisMonth: number
    remaining: number
    pendingProducts?: { id: string; name: string }[]
  } | null
  contentLines: { id: string; name: string; count: number }[]
}

export interface Notification<TMeta = EmptyWarehouseNoticeMeta> {
  id: string
  user_id: string
  type: string
  title: string
  body: string | null
  meta?: TMeta | null
  task_id: string | null
  is_read: boolean
  created_at: string
  task?: (Pick<Task, 'id' | 'status'> & { content_title: string | null }) | null
}

// ── Pagination ──────────────────────────────────

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

// ── Query Params ────────────────────────────────

export interface TasksQuery {
  status?: TaskStatus | ''
  team_id?: string
  assignee_id?: string
  month?: string
  deadline_date?: string
  deadline_from?: string
  deadline_to?: string
  /** Lọc theo thời điểm task được duyệt/từ chối (reviewed_at) — dùng cho tab "Video đã làm" (status APPROVED) */
  reviewed_from?: string
  reviewed_to?: string
  /** ISO datetime — chỉ task nộp video trước thời điểm này (picker "Gắn vào video đã làm") */
  submitted_before?: string
  /** Mã tuyến A1…A5 (so theo tên tuyến) */
  content_line?: string
  /** Lọc theo tuyến nội dung / dòng sản phẩm (id) — dòng SP suy qua sản phẩm gắn trên task nếu task chưa có */
  content_line_id?: string
  product_line_id?: string
  task_type?: 'auto' | 'extra' | 'manual' | ''
  page?: number
  limit?: number
  search?: string
  sort?: 'created_at' | 'updated_at' | 'submitted_at'
  /** Cột "Quá hạn" (Kanban) — chỉ lấy task đang xử lý đã trễ hạn, bỏ qua deadline_from/to */
  overdue?: boolean
  /** Loại task đã trễ hạn khỏi kết quả — dùng cho các cột trạng thái khác để không hiện trùng với cột "Quá hạn" */
  exclude_overdue?: boolean
}

/** Tham số cho getTaskHeaderCounts — gộp đếm header "N task" + 2 badge "Video chờ duyệt"/
 * "Content chờ duyệt" thành 1 request (xem tasks.controller.ts: GET tasks/header-counts). */
export interface TaskHeaderCountsQuery {
  status?: TaskStatus | ''
  team_id?: string
  assignee_id?: string
  search?: string
  deadline_from?: string
  deadline_to?: string
  /** Khoảng ngày riêng cho badge "Video chờ duyệt" — KHÔNG dùng chung deadline_from/to */
  pending_from?: string
  pending_to?: string
  /** Bộ lọc chung màn Nhiệm vụ — áp cho tổng "N task" lẫn 2 badge chờ duyệt */
  content_line_id?: string
  product_line_id?: string
  /** Khoảng ngày gửi duyệt cho badge "Content chờ duyệt" */
  approval_from?: string
  approval_to?: string
  /** BE chỉ nhận diện 'auto'/'extra' (khớp QueryTaskHeaderCountsDto) — 'manual' được giữ trong type
   * cho khớp TasksQuery.task_type, gửi lên BE sẽ bị bỏ qua giống getTasks() hiện tại. */
  task_type?: 'auto' | 'extra' | 'manual' | ''
}

export interface TaskHeaderCounts {
  total: number
  submittedTotal: number
  contentApprovalTotal: number
}

export interface TaskVideoMatchMappedItem {
  platform: 'FACEBOOK'
  postId: string
  url: string
  caption: string
  publishedAt: string
  task: { id: string; title: string; assigneeName: string | null; teamName: string | null; contentLineName: string | null }
  score: number
  matchedBy: Record<string, unknown>
  alreadyLinked: boolean
}

export interface TaskVideoMatchRunResult {
  considered: number
  /** Số link vừa được gắn mới trong lượt chạy này. */
  matched: number
  /** Số bài hệ thống nhận ra task đã có sẵn đúng link. */
  alreadyLinked: number
  unmatched: number
  ambiguous: number
  mappedItems: TaskVideoMatchMappedItem[]
  /** Video auto-map từ các lượt trước, vẫn còn link trong task và thuộc đúng scope đang lọc. */
  existingMappedItems: TaskVideoMatchMappedItem[]
  /** Chỉ có khi AI đang bật và lượt này có video luật bỏ trống cần hỏi. */
  ai?: {
    mode: string
    /** Video gửi AI lượt này (không tính video dùng lại phán quyết cũ). */
    asked: number
    cached: number
    confident: number
    attached: number
    /** AI service không phản hồi — lượt sau hỏi lại. */
    failed: number
  }
}

export type BrandType = 'DO_DA' | 'TRANG_SUC'

export interface ProductsQuery {
  brand_type?: BrandType
  product_line_id?: string
  classification_id?: string
  team_id?: string
  user_id?: string
  owner?: 'global' | 'personal' | 'all' | ''
  is_active?: boolean
  page?: number
  limit?: number
  search?: string
  month?: string
}

export interface ContentsQuery {
  brand_type?: BrandType
  status?: ContentUsageStatus | ''
  content_line_id?: string
  classification_id?: string
  market?: string
  user_id?: string
  owner?: 'global' | 'personal' | 'all' | ''
  page?: number
  limit?: number
  search?: string
  month?: string
  product_sku?: string
}

export interface LinkedProduct {
  sku: string
  name: string | null
  image_url: string | null
  content_count: number
}

export interface SourcesQuery {
  brand_type?: BrandType
  type?: SourceType | ''
  product_id?: string
  user_id?: string
  owner?: 'global' | 'editor' | 'all' | ''
  added_by_id?: string
  is_active?: boolean
  page?: number
  limit?: number
  search?: string
  month?: string
}

export interface TeamSourcesQuery {
  brand_type?: BrandType
  type?: SourceType | ''
  product_id?: string
  team_product_id?: string
  added_by_id?: string
  is_active?: boolean
  search?: string
  month?: string
  page?: number
  limit?: number
}

// ── Dashboard Stats ─────────────────────────────

/** Task gắn tag Video AI trong kỳ (không tính task đã huỷ); `all_approved` = mọi video đã duyệt cùng phạm vi. */
export interface AiVideoStats {
  total: number
  approved: number
  all_approved: number
  tasks?: Record<string, number>
  video_by_line?: { line: string; count: number }[]
  product_by_category?: { category: string; count: number }[]
  content_by_classification?: { classification: string; count: number }[]
}

export interface TaskAutoDashboard {
  scope: 'global' | 'team' | 'personal'
  // Global (ADMIN / MANAGER)
  tasks?: {
    total: number
    pending?: number
    assigned?: number
    in_progress?: number
    submitted?: number
    approved?: number
    rejected?: number
    cancelled?: number
  }
  contents?: { available: number; in_task: number; used: number; archived: number }
  editors?: { total: number; approved: number; pending_approval: number }
  today_deadline?: number
  overdue?: number
  monthly_completed?: number
  ai_video?: AiVideoStats
  // Video/sản phẩm theo dòng sản phẩm đã tách sang GET /task-auto/product-video-stats
  // (xem getProductVideoStats() trong lib/api/task-auto.ts) — không còn nằm trong response này.
  // Team (LEADER)
  team?: { id: string; name: string; member_count: number } | null
  members?: Array<{
    user_id: string
    full_name: string
    email: string
    pending: number
    in_progress: number
    submitted: number
    approved: number
    ai_approved?: number
    kpi_target: number
  }>
  kpi?: {
    month: string
    total_target: number
    completed: number
    // personal only
    kpi_day?: number
    kpi_weekend?: number
    kpi_extra?: number
    content_paast_analyzed?: number
    content_paast_analyzed_actual?: number
  } | null
}

// ── Status Labels ───────────────────────────────

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: 'Chờ xử lý',
  ASSIGNED: 'Đã giao',
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
}

export const CONTENT_STATUS_LABELS: Record<ContentUsageStatus, string> = {
  AVAILABLE: 'Sẵn sàng',
  IN_TASK: 'Đang dùng',
  USED: 'Đã dùng',
  ARCHIVED: 'Lưu trữ',
}

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  PRODUCT_STOCK: 'Source sản phẩm',
  COLLECTED: 'Source sản phẩm sưu tầm',
  OUTRO: 'Source Outro',
  WORKSHOP: 'Source chế tác',
  HUYK: 'Source Huy-K',
}

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
}

export const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  PENDING: 'bg-slate-100 text-slate-600',
  ASSIGNED: 'bg-blue-100 text-blue-700',
  IN_PROGRESS: 'bg-amber-100 text-amber-700',
  SUBMITTED: 'bg-purple-100 text-purple-700',
  APPROVED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-gray-100 text-gray-500',
}
