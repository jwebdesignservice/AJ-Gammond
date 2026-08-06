import type { LucideIcon } from 'lucide-react'

interface Props {
  label: string
  value: number | string
  icon: LucideIcon
  /** Text colour class for the value and icon, e.g. 'text-amber-600'. */
  tone?: string
  /** Background class for the icon tile, e.g. 'bg-amber-50'. */
  bg?: string
}

/**
 * Compact stat tile used across the dashboards.
 *
 * Deliberately does not use the shared `.card` class: that carries 40px of
 * horizontal padding, which leaves almost no room for the value when three of
 * these sit side by side on a phone. Padding and layout step up with the
 * viewport instead — stacked and tight on mobile, inline and roomy above it.
 */
export default function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'text-gray-900',
  bg = 'bg-gray-100',
}: Props) {
  return (
    <div className="bg-white shadow-sm border border-gray-100 rounded-[3px] p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
      <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[3px] ${bg} flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-4 h-4 ${tone}`} />
      </div>
      <div className="min-w-0">
        <p className={`text-lg sm:text-xl font-bold leading-none ${tone}`}>{value}</p>
        <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mt-1 leading-tight">
          {label}
        </p>
      </div>
    </div>
  )
}
