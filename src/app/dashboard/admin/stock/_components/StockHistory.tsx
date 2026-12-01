'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Download, Search, History } from 'lucide-react'
import { MOVEMENT_LABELS, StockMovementRow, StockMovementType, csvCell } from '@/lib/stock'
import MovementList from './MovementList'
import { BTN_SECONDARY, FIELD } from './ui'

const RANGES = [
  { value: 'all', label: 'Any time', days: null },
  { value: '7', label: 'Last 7 days', days: 7 },
  { value: '30', label: 'Last 30 days', days: 30 },
  { value: '90', label: 'Last 90 days', days: 90 },
] as const

interface Props {
  movements: StockMovementRow[]
  hasMore: boolean
  nextLimit: number
  /** Server time the page was rendered, the reference point for date ranges. */
  now: number
}

export default function StockHistory({ movements, hasMore, nextLimit, now }: Props) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState<'all' | StockMovementType>('all')
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('all')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const days = RANGES.find((r) => r.value === range)?.days ?? null
    const cutoff = days === null ? null : now - days * 24 * 60 * 60 * 1000
    return movements.filter((m) => {
      if (type !== 'all' && m.type !== type) return false
      if (cutoff !== null && new Date(m.created_at).getTime() < cutoff) return false
      if (!q) return true
      return [m.item?.name, m.item?.sku, m.note, m.reference, m.person?.name, m.person?.email]
        .some((f) => f?.toLowerCase().includes(q))
    })
  }, [movements, search, type, range, now])

  const exportCsv = () => {
    const headers = ['Date', 'Item', 'Code', 'Type', 'Change', 'Quantity after', 'Unit', 'Note', 'Reference', 'By']
    const rows = filtered.map((m) => [
      new Date(m.created_at).toLocaleString('en-GB'),
      m.item?.name, m.item?.sku, MOVEMENT_LABELS[m.type], m.change, m.quantity_after, m.item?.unit,
      m.note, m.reference, m.person?.name || m.person?.email,
    ])
    const csv = [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `stock-history-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] p-3 grid grid-cols-1 md:grid-cols-[1fr_auto_auto_auto] gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${FIELD} pl-9`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item, note, reference or person…"
          />
        </div>
        <select className={FIELD} value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Type">
          <option value="all">All movements</option>
          {(Object.keys(MOVEMENT_LABELS) as StockMovementType[]).map((t) => (
            <option key={t} value={t}>{MOVEMENT_LABELS[t]}</option>
          ))}
        </select>
        <select className={FIELD} value={range} onChange={(e) => setRange(e.target.value as typeof range)} aria-label="Date range">
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <button type="button" className={BTN_SECONDARY} onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="w-4 h-4" />
          Export
        </button>
      </div>

      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px]">
        <h3 className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 font-bold text-gray-900 text-sm">
          <History className="w-4 h-4 text-gray-400" />
          Every stock movement
          <span className="text-gray-400 font-normal">({filtered.length})</span>
        </h3>
        <MovementList movements={filtered} showItem />
      </div>

      {hasMore && (
        <div className="text-center">
          <Link href={`/dashboard/admin/stock/history?limit=${nextLimit}`} scroll={false} className={BTN_SECONDARY}>
            Load older movements
          </Link>
        </div>
      )}
    </div>
  )
}
