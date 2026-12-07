/**
 * Search and filter controls for lists, in the style first used by the stock
 * counter: clickable summary tiles that double as quick filters, one compact
 * toolbar with a live search box and dropdowns, and a "Showing X of Y" line
 * with a way to clear everything.
 */
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Search, X } from 'lucide-react'

/** Input and select styling shared by the toolbars (and the stock forms). */
export const FIELD =
  'h-10 w-full rounded-[3px] border border-gray-200 bg-white px-3 text-sm text-gray-900 placeholder-gray-400 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent disabled:bg-gray-50 disabled:text-gray-500'

/** The white card the search box and dropdowns sit in. */
export function FilterBar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white border border-gray-100 shadow-sm rounded-[3px] p-3 ${className}`}>
      {children}
    </div>
  )
}

/** Search box that filters as you type. */
export function SearchField({
  value,
  onChange,
  placeholder,
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        className={`${FIELD} pl-9`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  )
}

export interface FilterOption {
  value: string
  label: string
}

export function FilterSelect({
  value,
  onChange,
  options,
  label,
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  options: readonly FilterOption[]
  /** Read out by screen readers; the first option names the filter visually. */
  label: string
  className?: string
}) {
  return (
    <select
      className={`${FIELD} cursor-pointer ${className}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

/**
 * Summary tile. With `onClick` it becomes a quick filter: pressing it shows
 * only those rows, pressing it again shows everything.
 */
export function FilterTile({
  label,
  value,
  icon: Icon,
  tone = 'text-gray-900',
  bg = 'bg-gray-100',
  selected = false,
  onClick,
}: {
  label: string
  value: ReactNode
  icon: LucideIcon
  /** Text colour for the value and icon, e.g. 'text-amber-600'. */
  tone?: string
  /** Background for the icon square, e.g. 'bg-amber-50'. */
  bg?: string
  selected?: boolean
  onClick?: () => void
}) {
  const clickable = !!onClick
  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={onClick}
      aria-pressed={clickable ? selected : undefined}
      className={`w-full text-left bg-white shadow-sm border rounded-[3px] p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 transition-colors ${
        selected ? 'border-[#1B4332] ring-1 ring-[#1B4332]' : 'border-gray-100'
      } ${clickable ? 'hover:border-gray-300 cursor-pointer' : 'cursor-default'}`}
    >
      <span className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[3px] ${bg} flex items-center justify-center flex-shrink-0`}>
        <Icon className={`w-4 h-4 ${tone}`} />
      </span>
      <span className="min-w-0">
        <span className={`block text-lg sm:text-xl font-bold leading-none truncate ${tone}`}>{value}</span>
        <span className="block text-[10px] font-semibold text-gray-500 uppercase tracking-wide mt-1 leading-tight">
          {label}
        </span>
      </span>
    </button>
  )
}

/** "Showing 12 of 40 submissions", plus "Clear filters" while any are on. */
export function FilterSummary({
  shown,
  total,
  noun,
  pluralNoun = `${noun}s`,
  filtersActive,
  onClear,
}: {
  shown: number
  total: number
  noun: string
  pluralNoun?: string
  filtersActive: boolean
  onClear: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-gray-600 px-0.5">
      <p>
        Showing <span className="font-bold text-gray-900">{shown.toLocaleString('en-GB')}</span>
        {shown !== total && <> of {total.toLocaleString('en-GB')}</>} {total === 1 ? noun : pluralNoun}
      </p>
      {filtersActive && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 text-[#1B4332] font-semibold hover:underline flex-shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          Clear filters
        </button>
      )}
    </div>
  )
}

/** Shown when nothing matches the current filters. */
export function NoMatches({ children, onClear }: { children: ReactNode; onClear?: () => void }) {
  return (
    <div className="card text-center py-12">
      <Search className="w-10 h-10 text-gray-300 mx-auto mb-3" />
      <p className="text-gray-600">{children}</p>
      {onClear && (
        <button type="button" onClick={onClear} className="mt-3 text-sm font-semibold text-[#1B4332] hover:underline">
          Clear filters
        </button>
      )}
    </div>
  )
}
