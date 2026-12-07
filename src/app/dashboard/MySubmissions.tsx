'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, ClipboardCheck, ClipboardList, FileText } from 'lucide-react'
import StatusBadge from '@/components/StatusBadge'
import { SiteRecord, Submission } from '@/lib/types'
import { DATE_RANGE_LABELS, DateRange, formatUK, parseDateRange, rangeStart } from '@/lib/dates'
import { FilterBar, FilterSelect, FilterSummary, NoMatches, SearchField } from '@/components/ListFilters'

// The list only needs these columns (see the queries on the page).
export type ChecklistRow = Pick<Submission, 'id' | 'created_at' | 'status' | 'name'>
export type SiteRecordRow = Pick<SiteRecord, 'id' | 'created_at' | 'status' | 'customer'>

export type MyEntry =
  | { type: 'checklist'; data: ChecklistRow }
  | { type: 'site_record'; data: SiteRecordRow }

type TypeFilter = 'all' | MyEntry['type']

const TYPES = [
  { value: 'all', label: 'All types' },
  { value: 'checklist', label: 'Checklists' },
  { value: 'site_record', label: 'Site records' },
] as const

const RANGES: DateRange[] = ['all', 'today', 'week', 'month']
const RANGE_OPTIONS = RANGES.map((r) => ({ value: r, label: DATE_RANGE_LABELS[r] }))

const label = (entry: MyEntry) => (entry.type === 'site_record' ? entry.data.customer : entry.data.name) ?? ''

interface Props {
  entries: MyEntry[]
  /** Request time from the server, so "today" means the same on both sides. */
  now: number
  /** Filters from the address bar, so they survive opening a form and coming back. */
  initial: { search?: string; filter?: string; type?: string }
}

export default function MySubmissions({ entries, now, initial }: Props) {
  const [search, setSearch] = useState(initial.search ?? '')
  const [range, setRange] = useState<DateRange>(parseDateRange(initial.filter, RANGES))
  const [type, setType] = useState<TypeFilter>(TYPES.find((t) => t.value === initial.type)?.value ?? 'all')

  useEffect(() => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (range !== 'all') params.set('filter', range)
    if (type !== 'all') params.set('type', type)
    const query = params.toString()
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname)
  }, [search, range, type])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const from = rangeStart(range, now)
    return entries.filter((e) => {
      if (type !== 'all' && e.type !== type) return false
      if (from !== null && new Date(e.data.created_at).getTime() < from) return false
      return !q || label(e).toLowerCase().includes(q)
    })
  }, [entries, search, range, type, now])

  const filtersActive = search.trim() !== '' || range !== 'all' || type !== 'all'
  const clearFilters = () => { setSearch(''); setRange('all'); setType('all') }

  return (
    <div className="space-y-4">
      <FilterBar className="flex flex-col md:flex-row gap-2">
        <SearchField
          className="flex-1"
          value={search}
          onChange={setSearch}
          placeholder="Search by customer or name…"
        />
        <div className="grid grid-cols-2 md:flex gap-2">
          <FilterSelect label="Date" value={range} onChange={(v) => setRange(v as DateRange)} options={RANGE_OPTIONS} className="md:w-40" />
          <FilterSelect label="Type" value={type} onChange={(v) => setType(v as TypeFilter)} options={TYPES} className="md:w-40" />
        </div>
      </FilterBar>

      {entries.length === 0 ? (
        <div className="card text-center py-14">
          <div className="w-16 h-16 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="font-semibold text-gray-900 mb-1">No submissions yet</h3>
          <p className="text-gray-500 text-sm">Your submitted forms will appear here.</p>
        </div>
      ) : (
        <>
          <FilterSummary
            shown={filtered.length}
            total={entries.length}
            noun="submission"
            filtersActive={filtersActive}
            onClear={clearFilters}
          />

          {filtered.length === 0 ? (
            <NoMatches onClear={clearFilters}>No submissions match these filters.</NoMatches>
          ) : (
            <div className="space-y-3">
              {filtered.map((entry) => {
                const isChecklist = entry.type === 'checklist'
                const isDraft = entry.data.status === 'draft'
                // Drafts open straight into the editor so the user can add more
                // daily entries and submit when ready.
                const href = isChecklist
                  ? `/dashboard/submission/${entry.data.id}`
                  : isDraft
                  ? `/dashboard/site-record/${entry.data.id}/edit`
                  : `/dashboard/site-record/${entry.data.id}`
                const name = label(entry)

                return (
                  <Link
                    key={`${entry.type}-${entry.data.id}`}
                    href={href}
                    className="card-hover flex items-center gap-4"
                  >
                    <div className="w-10 h-10 bg-gray-100 rounded-[3px] flex items-center justify-center flex-shrink-0">
                      {isChecklist
                        ? <ClipboardCheck className="w-5 h-5 text-gray-500" />
                        : <ClipboardList className="w-5 h-5 text-gray-500" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                          {isChecklist ? 'Checklist' : 'Site Record'}
                        </span>
                      </div>
                      <p className="font-semibold text-gray-900 text-sm">
                        {formatUK(entry.data.created_at, {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {formatUK(entry.data.created_at, { hour: '2-digit', minute: '2-digit' })}
                        {name ? ` · ${name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusBadge status={entry.data.status} />
                      <ChevronRight className="w-4 h-4 text-gray-400" />
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
