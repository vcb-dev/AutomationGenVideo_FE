'use client'

import { X, Edit2, Zap, Target, ShoppingBag, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { TaskStatusBadge } from '@/components/task-auto/StatusBadge'
import { AiVideoBadge } from '@/components/task-auto/AiVideoBadge'
import type { Task } from '@/types/task-auto'

interface Props {
  task: Task | undefined
  editMode: boolean
  loading?: boolean
  contentTitle?: string | null
  contentCode?: string | null
  productName?: string | null
  productSku?: string | null
  onToggleEdit: () => void
  /** Mở modal tạo task điền sẵn từ task này (không có thì ẩn nút) */
  onDuplicate?: () => void
  onClose: () => void
}

export function TaskPanelHeader({
  task, editMode, loading = false, contentTitle, contentCode, productName, productSku,
  onToggleEdit, onDuplicate, onClose,
}: Props) {
  return (
    <div className="flex items-start gap-4 px-6 py-4 bg-white border-b border-gray-100 shrink-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <h2 className="text-base font-bold text-gray-900 leading-snug line-clamp-2">
            {contentTitle || 'Chi tiết Task'}
          </h2>
          {contentCode && (
            <span className="font-mono text-xs text-gray-400 shrink-0">{contentCode}</span>
          )}
          {task && <TaskStatusBadge status={task.status} />}
          {task && (task.task_type === 'AUTO' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
              <Target className="w-3 h-3" /> Auto
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-violet-100 text-violet-700">
              <Zap className="w-3 h-3" /> Sáng tạo
            </span>
          ))}
          {task?.is_ai_video && <AiVideoBadge size="md" />}
        </div>
        {productName && (
          <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1 truncate">
            <ShoppingBag className="w-3 h-3 shrink-0" />
            <span className="truncate">{productName}</span>
            {productSku && <span className="font-mono text-gray-300 shrink-0">· {productSku}</span>}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {task && onDuplicate && (
          <button
            type="button"
            onClick={onDuplicate}
            disabled={loading}
            title="Tạo nhiệm vụ mới cùng team, người được giao, sản phẩm, nguồn — chỉ chọn content mới"
            className="px-3 py-1.5 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1.5 hover:bg-gray-100 text-gray-500 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            Nhân bản
          </button>
        )}
        {/* Task Auto cũng sửa được — nhưng chỉ đổi content (xem TaskDetailPanel), SP/nguồn khoá */}
        {task && (
          <button
            onClick={onToggleEdit}
            disabled={loading}
            title={editMode ? 'Thoát chỉnh sửa' : 'Chỉnh sửa task'}
            className={cn(
              'px-3 py-1.5 rounded-lg transition-colors text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed',
              editMode
                ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                : 'hover:bg-gray-100 text-gray-400 hover:text-gray-600'
            )}
          >
            <Edit2 className="w-3.5 h-3.5" />
            {editMode ? 'Đang sửa' : 'Sửa'}
          </button>
        )}
        <button onClick={onClose}
          className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors text-gray-400 hover:text-gray-600">
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  )
}
