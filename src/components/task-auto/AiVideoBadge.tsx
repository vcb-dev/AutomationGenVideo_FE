import { useId } from 'react'
import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

export function AiVideoBadge({ size = 'sm', className }: { size?: 'sm' | 'md'; className?: string }) {
  return (
    <span
      title="Video AI"
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-bold bg-fuchsia-50 text-fuchsia-700',
        size === 'sm' ? 'rounded-md px-1.5 py-0.5 text-[10px]' : 'rounded-full px-2.5 py-1 text-xs',
        className,
      )}
    >
      <Sparkles className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} aria-hidden />
      {size === 'sm' ? 'AI' : 'Video AI'}
    </span>
  )
}

export function AiVideoSwitch({ checked, onChange, disabled, className }: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  className?: string
}) {
  const hintId = useId()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Video AI"
      aria-describedby={hintId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors motion-reduce:transition-none',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'border-fuchsia-200 bg-fuchsia-50/60' : 'border-gray-200 bg-white hover:border-fuchsia-200',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors motion-reduce:transition-none',
          checked ? 'bg-fuchsia-600 text-white' : 'bg-fuchsia-50 text-fuchsia-600',
        )}
      >
        <Sparkles className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-800">Video AI</span>
        <span id={hintId} className="block text-xs leading-5 text-slate-500">
          Video làm bằng AI. Khi đăng Facebook nhớ gắn #aa để tính lượt xem video AI.
        </span>
      </span>
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors motion-reduce:transition-none',
          checked ? 'bg-fuchsia-600' : 'bg-gray-300',
        )}
      >
        <span
          className={cn(
            'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none',
            checked && 'translate-x-5',
          )}
        />
      </span>
    </button>
  )
}
