import type { LucideIcon } from 'lucide-react'

interface Props {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  /** Small label above the title, e.g. "Admin". */
  eyebrow?: string
  /** Buttons or links shown on the right (below the title on phones). */
  actions?: React.ReactNode
}

/** The one page header used across the dashboard so every screen opens the same way. */
export default function PageHeader({ icon: Icon, title, description, eyebrow, actions }: Props) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pt-1 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 bg-[#1B4332] rounded-[3px] flex items-center justify-center flex-shrink-0 shadow-sm">
          <Icon className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          {eyebrow && (
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#2D6A4F] leading-none mb-1">
              {eyebrow}
            </p>
          )}
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight truncate">{title}</h1>
          {description && <p className="text-gray-500 text-sm mt-0.5">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0">{actions}</div>}
    </div>
  )
}
