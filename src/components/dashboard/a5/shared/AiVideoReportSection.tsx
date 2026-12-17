"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { facebookService } from "@/services/facebookService";
import type { AiVideoStats } from "@/types/task-auto";
import { LeaderContentByClassificationChart } from "../leader/LeaderContentByClassificationChart";
import { LeaderProductCategoryChart } from "../leader/LeaderProductCategoryChart";
import { LeaderVideoByLineChart } from "../leader/LeaderVideoByLineChart";
import { SectionHeading } from "./SectionHeading";

const AI_COLOR = "#c026d3";
const fmt = (n: number) => n.toLocaleString("vi-VN");
const compactFmt = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

function AiStatCard({ label, value, sub, bar, title, busy }: {
  label: string;
  value: string;
  sub: string;
  bar?: number;
  title?: string;
  busy?: boolean;
}) {
  return (
    <div
      aria-busy={busy}
      className={cn("h-full rounded-xl border border-gray-100 bg-white p-5 shadow-sm transition-opacity duration-200", busy && "opacity-50")}
    >
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-3 flex items-center gap-3">
        <span className="text-3xl font-extrabold tabular-nums text-gray-900" title={title}>{value}</span>
        {bar !== undefined && (
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
            <div className="h-full rounded-full bg-fuchsia-500" style={{ width: `${Math.min(100, bar)}%` }} />
          </div>
        )}
      </div>
      <div className="mt-2 text-xs text-gray-500">{sub}</div>
    </div>
  );
}

export function AiVideoReportSection({ stats, dateFrom, dateTo, teamId }: {
  stats?: AiVideoStats;
  dateFrom: string;
  dateTo: string;
  teamId?: string;
}) {
  const { data: views, isLoading: viewsLoading, isPlaceholderData } = useQuery({
    queryKey: ["task-auto", "content-line-views", dateFrom, dateTo, teamId ?? "", ""],
    queryFn: () => facebookService.getContentLineViews({ date_from: dateFrom, date_to: dateTo, team_id: teamId }),
    enabled: !!(dateFrom && dateTo),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  });

  const total = stats?.total ?? 0;
  const approved = stats?.approved ?? 0;
  const allApproved = stats?.all_approved ?? 0;
  const tasks = stats?.tasks ?? {};
  const aiViews = views?.ai?.views ?? 0;
  const allViews = views?.total.views ?? 0;

  return (
    <section aria-label="Video AI" className="mt-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <SectionHeading icon={Sparkles} iconClassName="text-fuchsia-600">Video AI</SectionHeading>
        <span className="text-xs text-gray-500">Task gắn tag Video AI có hạn chót trong kỳ · lượt xem theo video Facebook có #aa</span>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AiStatCard
          label="Video AI đã duyệt"
          value={fmt(approved)}
          bar={pct(approved, allApproved)}
          sub={allApproved > 0 ? `${pct(approved, allApproved)}% trong ${fmt(allApproved)} video đã duyệt` : "Chưa có video nào được duyệt"}
        />
        <AiStatCard
          label="Task gắn tag AI"
          value={fmt(total)}
          bar={total > 0 ? pct(approved, total) : undefined}
          sub={total > 0
            ? `Duyệt ${pct(approved, total)}% · ${fmt(tasks.submitted ?? 0)} chờ duyệt · ${fmt(tasks.rejected ?? 0)} từ chối`
            : "Chưa có task nào gắn tag Video AI"}
        />
        <AiStatCard
          label="Lượt xem video AI"
          busy={viewsLoading || isPlaceholderData}
          value={viewsLoading ? "…" : compactFmt.format(aiViews)}
          title={fmt(aiViews)}
          sub={allViews > 0 ? `${pct(aiViews, allViews)}% lượt xem video Facebook trong kỳ` : "Chưa có lượt xem trong kỳ"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <LeaderVideoByLineChart
            data={stats?.video_by_line ?? []}
            title="Video AI theo tuyến"
            emptyText="Chưa có video AI được duyệt theo tuyến (A1-A5) trong kỳ này."
            color={AI_COLOR}
          />
        </div>
        <LeaderProductCategoryChart
          data={stats?.product_by_category ?? []}
          title="Video AI theo sản phẩm"
          emptyText="Chưa có video AI được duyệt gắn dòng sản phẩm trong kỳ này."
        />
        <LeaderContentByClassificationChart
          data={stats?.content_by_classification ?? []}
          title="Content video AI theo phân loại"
          emptyText="Chưa có task AI nào trong kỳ này."
        />
      </div>
    </section>
  );
}
