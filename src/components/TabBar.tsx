'use client'

import type { LucideIcon } from 'lucide-react'

export interface TabItem {
  value: string
  label: string
  icon: LucideIcon
  count?: number
}

interface Props {
  tabs: TabItem[]
  active: string
  onChange: (value: string) => void
  className?: string
}

/** Underlined tab bar shared by the employee and admin holiday screens. */
export default function TabBar({ tabs, active, onChange, className = '' }: Props) {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-4 sm:gap-6 border-b border-gray-200 overflow-x-auto ${className}`}
    >
      {tabs.map(({ value, label, icon: Icon, count }) => {
        const isActive = value === active
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(value)}
            className={`relative flex items-center gap-2 px-1 pb-3 text-sm font-semibold whitespace-nowrap transition-colors ${
              isActive ? 'text-[#1B4332]' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
            {!!count && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                  isActive ? 'bg-[#1B4332] text-white' : 'bg-gray-200 text-gray-600'
                }`}
              >
                {count}
              </span>
            )}
            {isActive && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B4332]" />}
          </button>
        )
      })}
    </div>
  )
}
