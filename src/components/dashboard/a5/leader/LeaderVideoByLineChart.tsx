"use client";

import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";

interface LeaderVideoByLineChartProps {
  data: { line: string; count: number }[];
  title?: string;
  emptyText?: string;
  color?: string;
}

const BAR_COLOR = "#4f6ef7";

/** Số video (task đã duyệt) trong tháng của cả team, gộp theo tuyến nội dung A1-A5. */
export function LeaderVideoByLineChart({
  data,
  title = "Team - Số video theo tuyến",
  emptyText = "Chưa có video được duyệt theo tuyến (A1-A5) trong tháng này.",
  color = BAR_COLOR,
}: LeaderVideoByLineChartProps) {
  const hasData = data.length > 0 && data.some((d) => d.count > 0);

  return (
    <div className="mb-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title}
      </div>
      <div className="mb-3 flex items-center gap-1.5 text-xs text-gray-400">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        Số lượng
      </div>
      {!hasData ? (
        <p className="py-8 text-center text-xs text-gray-400">
          {emptyText}
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="line" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#6b7280" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#9ca3af" }} allowDecimals={false} />
              <Bar dataKey="count" fill={color} radius={[6, 6, 0, 0]} maxBarSize={56}>
                <LabelList dataKey="count" position="top" style={{ fill: "#1f2937", fontSize: 12, fontWeight: 700 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
