'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, LayoutGrid } from 'lucide-react'

const dateFilters = [
  { label: 'All time',   value: 'all' },
  { label: 'Today',      value: 'today' },
  { label: 'This week',  value: 'week' },
  { label: 'This month', value: 'month' },
]

const typeFilters = [
  { label: 'All types',    value: 'all' },
  { label: 'Checklists',   value: 'checklist' },
  { label: 'Site records', value: 'site_record' },
]

const SELECT_CLASS =
  'w-full h-10 rounded-[3px] border border-gray-200 bg-white pl-9 pr-3 text-sm font-medium text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent cursor-pointer'

export default function DateFilter() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeDate = searchParams.get('filter') ?? 'all'
  const activeType = searchParams.get('type') ?? 'all'

  const setParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value === 'all') {
      params.delete(key)
    } else {
      params.set(key, value)
    }
    router.push(`/dashboard?${params.toString()}`)
  }

  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="relative w-full sm:w-[190px] flex-shrink-0">
        <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <select
          value={activeDate}
          onChange={(e) => setParam('filter', e.target.value)}
          className={SELECT_CLASS}
          aria-label="Filter by date"
        >
          {dateFilters.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>

      <div className="relative w-full sm:w-[190px] flex-shrink-0">
        <LayoutGrid className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <select
          value={activeType}
          onChange={(e) => setParam('type', e.target.value)}
          className={SELECT_CLASS}
          aria-label="Filter by type"
        >
          {typeFilters.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>
    </div>
  )
}
