import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'

export interface SectionTab {
  href: string
  label: string
  icon: LucideIcon
  count?: number
  active?: boolean
}

/**
 * Compact segmented control for switching between the admin's top-level areas.
 * Deliberately small so it reads as navigation rather than page content.
 */
export default function SectionSwitch({ tabs }: { tabs: SectionTab[] }) {
  return (
    // Full width on phones so the two options split the row evenly rather than
    // overflowing; shrinks to its content from tablet up.
    <div className="flex sm:inline-flex items-center gap-1 p-1 bg-gray-100 rounded-[3px] max-w-full">
      {tabs.map(({ href, label, icon: Icon, count, active }) => (
        <Link
          key={href}
          href={href}
          aria-current={active ? 'page' : undefined}
          className={`flex flex-1 sm:flex-none items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-[3px] text-[13px] sm:text-sm font-semibold transition-colors min-w-0 ${
            active
              ? 'bg-white text-[#1B4332] shadow-sm'
              : 'text-gray-500 hover:text-gray-900'
          }`}
        >
          <Icon className="w-4 h-4 flex-shrink-0" />
          <span className="truncate">{label}</span>
          {!!count && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                active ? 'bg-[#1B4332] text-white' : 'bg-gray-200 text-gray-600'
              }`}
            >
              {count}
            </span>
          )}
        </Link>
      ))}
    </div>
  )
}
