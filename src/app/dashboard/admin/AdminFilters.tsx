'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Search, X, ClipboardCheck, FileText, LayoutGrid, SlidersHorizontal } from 'lucide-react'

const TYPES = [
  { value: 'all',         label: 'All Types',    icon: LayoutGrid },
  { value: 'checklist',   label: 'Checklists',   icon: ClipboardCheck },
  { value: 'site_record', label: 'Site Records', icon: FileText },
]

const STATUSES = [
  { value: 'all',      label: 'All statuses' },
  { value: 'pending',  label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const DATE_RANGES = [
  { label: 'All time',     value: 'all' },
  { label: 'Today',        value: 'today' },
  { label: 'Last 7 days',  value: '7d' },
  { label: 'This month',   value: 'month' },
  { label: 'Last 30 days', value: '30d' },
]

function getDateFrom(range: string): string {
  const now = new Date()
  switch (range) {
    case 'today':
      return now.toISOString().split('T')[0]
    case '7d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 7)
      return d.toISOString().split('T')[0]
    }
    case 'month':
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
    case '30d': {
      const d = new Date(now)
      d.setDate(d.getDate() - 30)
      return d.toISOString().split('T')[0]
    }
    default:
      return ''
  }
}

const SELECT_CLASS =
  'h-10 rounded-[3px] border border-gray-200 bg-white px-3 text-sm text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent cursor-pointer'

export default function AdminFilters() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('search') || '')
  const status = searchParams.get('status') || 'all'
  const type = searchParams.get('type') || 'all'
  const range = searchParams.get('range') || 'all'

  // Filters apply immediately — no separate "Apply" step to remember.
  const apply = (next: Partial<{ search: string; status: string; type: string; range: string }>) => {
    const merged = { search, status, type, range, ...next }
    const params = new URLSearchParams()
    if (merged.search) params.set('search', merged.search)
    if (merged.status !== 'all') params.set('status', merged.status)
    if (merged.type !== 'all') params.set('type', merged.type)
    if (merged.range !== 'all') {
      params.set('range', merged.range)
      params.set('from', getDateFrom(merged.range))
    }
    router.push(`/dashboard/admin${params.toString() ? `?${params}` : ''}`)
  }

  const clearAll = () => {
    setSearch('')
    router.push('/dashboard/admin')
  }

  const hasFilters = !!search || status !== 'all' || type !== 'all' || range !== 'all'

  return (
    <div className="space-y-3">
      {/* Form type — the primary choice, so it sits on its own */}
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {TYPES.map(({ value, label, icon: Icon }) => {
          const active = type === value
          return (
            <button
              key={value}
              type="button"
              onClick={() => apply({ type: value })}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-[3px] text-sm font-semibold whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-[#1B4332] border-[#1B4332] text-white shadow-sm'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </button>
          )
        })}
      </div>

      {/* Everything else, compact */}
      <div className="card">
        <div className="flex flex-col lg:flex-row gap-3">
          <form
            onSubmit={(e) => { e.preventDefault(); apply({ search }) }}
            className="relative flex-1 min-w-0"
          >
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onBlur={() => apply({ search })}
              placeholder="Search by name or email…"
              className="w-full h-10 rounded-[3px] border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent"
            />
          </form>

          <div className="flex gap-3">
            <select
              value={status}
              onChange={(e) => apply({ status: e.target.value })}
              className={`${SELECT_CLASS} flex-1 lg:flex-none lg:w-[150px]`}
              aria-label="Status"
            >
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>

            <select
              value={range}
              onChange={(e) => apply({ range: e.target.value })}
              className={`${SELECT_CLASS} flex-1 lg:flex-none lg:w-[150px]`}
              aria-label="Date range"
            >
              {DATE_RANGES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="h-10 px-3 rounded-[3px] border border-gray-200 text-sm font-semibold text-gray-500 hover:text-gray-900 hover:border-gray-300 transition-colors flex items-center gap-1.5 flex-shrink-0"
                title="Clear all filters"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {!hasFilters && (
          <p className="flex items-center gap-1.5 text-xs text-gray-400 mt-2.5">
            <SlidersHorizontal className="w-3 h-3" />
            Filters apply as you choose them.
          </p>
        )}
      </div>
    </div>
  )
}
