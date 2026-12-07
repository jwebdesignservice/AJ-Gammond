'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ClipboardCheck, FileText, Clock, CheckCircle2, AlertCircle, Inbox } from 'lucide-react'
import StatusBadge from '@/components/StatusBadge'
import { SubmissionStatus } from '@/lib/types'
import { DATE_RANGE_LABELS, DateRange, formatUK, parseDateRange, rangeStart } from '@/lib/dates'
import {
  FilterBar, FilterSelect, FilterSummary, FilterTile, NoMatches, SearchField,
} from '@/components/ListFilters'

export type AdminListItem = {
  id: string
  type: 'checklist' | 'site_record'
  /** Checklist name or site record customer. */
  name: string
  email: string
  userName: string
  status: SubmissionStatus
  created_at: string
}

type TypeFilter = 'all' | AdminListItem['type']
type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

const TYPES = [
  { value: 'all', label: 'All types' },
  { value: 'checklist', label: 'Checklists' },
  { value: 'site_record', label: 'Site records' },
] as const

const STATUSES = [
  { value: 'all', label: 'Any status' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
] as const

const RANGES: DateRange[] = ['all', 'today', '7d', 'month', '30d']
const RANGE_OPTIONS = RANGES.map((r) => ({ value: r, label: DATE_RANGE_LABELS[r] }))

const pick = <T extends string>(raw: string | undefined, options: readonly { value: T }[]): T =>
  options.find((o) => o.value === raw)?.value ?? options[0].value

interface Props {
  items: AdminListItem[]
  /** Request time from the server, so "today" means the same on both sides. */
  now: number
  /** Filters from the address bar, so they survive opening a submission and coming back. */
  initial: { search?: string; type?: string; status?: string; range?: string }
}

export default function SubmissionsList({ items, now, initial }: Props) {
  const [search, setSearch] = useState(initial.search ?? '')
  const [type, setType] = useState<TypeFilter>(pick(initial.type, TYPES))
  const [status, setStatus] = useState<StatusFilter>(pick(initial.status, STATUSES))
  const [range, setRange] = useState<DateRange>(parseDateRange(initial.range, RANGES))

  // Keep the address bar in step without reloading, so Back from a
  // submission returns to the same filtered list.
  useEffect(() => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (type !== 'all') params.set('type', type)
    if (status !== 'all') params.set('status', status)
    if (range !== 'all') params.set('range', range)
    const query = params.toString()
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname)
  }, [search, type, status, range])

  // Everything except the status filter, so each tile shows how many it would leave.
  const matching = useMemo(() => {
    const q = search.trim().toLowerCase()
    const from = rangeStart(range, now)
    return items.filter((i) => {
      if (type !== 'all' && i.type !== type) return false
      if (from !== null && new Date(i.created_at).getTime() < from) return false
      if (!q) return true
      return [i.name, i.email, i.userName].some((f) => f.toLowerCase().includes(q))
    })
  }, [items, search, type, range, now])

  const filtered = status === 'all' ? matching : matching.filter((i) => i.status === status)
  const count = (s: SubmissionStatus) => matching.filter((i) => i.status === s).length

  const filtersActive = search.trim() !== '' || type !== 'all' || status !== 'all' || range !== 'all'
  const clearFilters = () => { setSearch(''); setType('all'); setStatus('all'); setRange('all') }

  const tiles = [
    { key: 'pending',  label: 'Pending',  icon: Clock,        tone: 'text-amber-600', bg: 'bg-amber-50' },
    { key: 'approved', label: 'Approved', icon: CheckCircle2, tone: 'text-green-600', bg: 'bg-green-50' },
    { key: 'rejected', label: 'Rejected', icon: AlertCircle,  tone: 'text-red-600',   bg: 'bg-red-50' },
  ] as const

  return (
    <div className="space-y-5">
      {/* Summary — each tile also filters the list */}
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <FilterTile
            key={t.key}
            label={t.label}
            value={count(t.key)}
            icon={t.icon}
            tone={t.tone}
            bg={t.bg}
            selected={status === t.key}
            onClick={() => setStatus(status === t.key ? 'all' : t.key)}
          />
        ))}
      </div>

      <FilterBar className="flex flex-col md:flex-row gap-2">
        <SearchField
          className="flex-1"
          value={search}
          onChange={setSearch}
          placeholder="Search name, email or customer…"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:flex gap-2">
          <FilterSelect label="Type" value={type} onChange={(v) => setType(v as TypeFilter)} options={TYPES} className="md:w-36" />
          <FilterSelect label="Status" value={status} onChange={(v) => setStatus(v as StatusFilter)} options={STATUSES} className="md:w-36" />
          <FilterSelect
            label="Date"
            value={range}
            onChange={(v) => setRange(v as DateRange)}
            options={RANGE_OPTIONS}
            className="col-span-2 sm:col-span-1 md:w-36"
          />
        </div>
      </FilterBar>

      <FilterSummary
        shown={filtered.length}
        total={items.length}
        noun="submission"
        filtersActive={filtersActive}
        onClear={clearFilters}
      />

      {items.length === 0 ? (
        <div className="card text-center py-12">
          <Inbox className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-600">No submissions yet.</p>
        </div>
      ) : filtered.length === 0 ? (
        <NoMatches onClear={clearFilters}>No submissions match these filters.</NoMatches>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Link
              key={`${item.type}-${item.id}`}
              href={
                item.type === 'checklist'
                  ? `/dashboard/admin/submission/${item.id}`
                  : `/dashboard/admin/site-record/${item.id}`
              }
              className="card block hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-8 h-8 rounded-[3px] flex items-center justify-center flex-shrink-0 ${
                    item.type === 'checklist'
                      ? 'bg-blue-50 text-blue-600'
                      : 'bg-emerald-50 text-emerald-600'
                  }`}>
                    {item.type === 'checklist' ? (
                      <ClipboardCheck className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{item.name}</p>
                    <p className="text-sm text-gray-600 truncate">
                      {item.email || 'Unknown user'}
                      <span className="text-gray-400 mx-1">·</span>
                      <span className="text-gray-400">
                        {item.type === 'checklist' ? 'Checklist' : 'Site Record'}
                      </span>
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatUK(item.created_at, {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
                <StatusBadge status={item.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
