'use client'

import type { ReactNode } from 'react'
import { CheckCircle2, Send, Sparkles, XCircle, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AiVideoStats } from '@/types/task-auto'
import { AiVideoBadge } from '@/components/task-auto/AiVideoBadge'
import { DashboardCard, KpiTile, SectionHeader, StatusDonut } from './DashboardUI'
import { VideoByLineCard } from './VideoByLineCard'
import { ContentByClassificationCard } from './ContentByClassificationCard'
import { rateTone } from './tokens'

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const fmt = (n: number) => n.toLocaleString('vi-VN')

function AiTiles({ stats }: { stats: AiVideoStats }) {
  const t = stats.tasks ?? {}
  const { total, approved, all_approved } = stats
  const share = pct(approved, all_approved)
  const doneRate = pct(approved, total)
  const rejected = t.rejected ?? 0
  const rejectRate = pct(rejected, total)
  const assigned = (t.assigned ?? 0) + (t.pending ?? 0)
  const inProgress = t.in_progress ?? 0

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      <KpiTile
        label="Video AI đã duyệt" value={fmt(approved)} icon={Sparkles} tone="brand"
        hint={all_approved > 0 ? `${share}% trong ${fmt(all_approved)} video đã duyệt` : 'Chưa có video nào được duyệt'}
        progress={share}
        title="Task gắn tag Video AI đã duyệt, so với mọi video đã duyệt cùng kỳ và phạm vi"
      />
      <KpiTile
        label="Tỷ lệ hoàn thành" value={`${doneRate}%`} icon={CheckCircle2} tone="success"
        hint={`${fmt(approved)}/${fmt(total)} task AI đã duyệt`}
        progress={doneRate} progressTone={rateTone(doneRate)}
        title="Task AI đã duyệt / tổng task AI trong kỳ (không tính task đã huỷ)"
      />
      <KpiTile
        label="Đang thực hiện" value={fmt(assigned + inProgress)} icon={Zap} tone="info"
        hint={`${fmt(assigned)} đã giao · ${fmt(inProgress)} đang làm`}
      />
      <KpiTile
        label="Chờ duyệt" value={fmt(t.submitted ?? 0)} icon={Send} tone="violet"
        hint="Đã nộp, chờ leader duyệt"
      />
      <KpiTile
        label="Bị từ chối" value={fmt(rejected)} icon={XCircle} tone="danger"
        alert={rejectRate > 20}
        hint={`${rejectRate}% số task AI`}
      />
    </div>
  )
}

function AiEmptyCard() {
  return (
    <DashboardCard title="Task Video AI" subtitle="Task gắn tag Video AI có hạn chót trong kỳ">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fuchsia-50 text-fuchsia-600" aria-hidden>
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-700">Chưa có task nào gắn tag Video AI trong kỳ</p>
          <p className="text-xs text-slate-500">Bật “Video AI” khi tạo hoặc sửa nhiệm vụ để tách riêng số liệu video AI</p>
        </div>
      </div>
    </DashboardCard>
  )
}

export function AiVideoSection({ stats, scopeLabel, viewsCard, showClassification = false }: {
  stats?: AiVideoStats
  scopeLabel: string
  viewsCard?: ReactNode
  showClassification?: boolean
}) {
  const hasTasks = (stats?.total ?? 0) > 0
  const withClassification = showClassification && hasTasks

  return (
    <section aria-label="Video AI">
      <SectionHeader
        title="Video AI"
        description={`${scopeLabel} · task gắn tag Video AI có hạn chót trong kỳ, lượt xem theo #aa`}
        right={<AiVideoBadge size="md" />}
      />
      <div className="space-y-5">
        {stats && hasTasks ? (
          <>
            <AiTiles stats={stats} />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <VideoByLineCard
                data={stats.video_by_line}
                title="Video AI theo tuyến"
                subtitle="Video AI đã duyệt theo tuyến A1–A5"
                unitLabel="video AI đã duyệt"
                emptyLabel="Chưa có video AI nào được duyệt theo tuyến"
              />
              <VideoByLineCard
                data={(stats.product_by_category ?? []).map(p => ({ line: p.category, count: p.count }))}
                title="Video AI theo dòng sản phẩm"
                subtitle="GMV · Traffic · Profit"
                itemLabel="Dòng" unitLabel="video AI đã duyệt"
                emptyLabel="Chưa có video AI nào được duyệt theo dòng sản phẩm"
              />
              <DashboardCard title="Trạng thái task AI" subtitle="Task AI có hạn chót trong kỳ, kể cả task quá hạn" className="flex flex-col">
                <div className="flex flex-1 flex-col justify-center p-5">
                  <StatusDonut tasks={stats.tasks ?? {}} size="sm" layout="column" />
                </div>
              </DashboardCard>
            </div>
          </>
        ) : (
          <AiEmptyCard />
        )}

        {(viewsCard || withClassification) && (
          <div className={cn('grid grid-cols-1 gap-5', withClassification && viewsCard && 'lg:grid-cols-5')}>
            {viewsCard && <div className={cn('flex min-w-0 [&>*]:flex-1', withClassification && 'lg:col-span-3')}>{viewsCard}</div>}
            {withClassification && (
              <ContentByClassificationCard
                data={stats?.content_by_classification}
                title="Content video AI theo phân loại"
                subtitle={`${scopeLabel} · task AI trong kỳ`}
                className={viewsCard ? 'lg:col-span-2' : undefined}
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}
