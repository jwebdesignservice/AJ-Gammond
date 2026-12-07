'use client'

import Link from 'next/link'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Download, Search, History, Loader2 } from 'lucide-react'
import {
  HISTORY_RANGES, MOVEMENT_LABELS, StockMovementRow, StockMovementType, downloadCsv, movementMatches,
} from '@/lib/stock'
import { exportStockHistory } from '../actions'
import MovementList from './MovementList'
import { BTN_SECONDARY, ErrorNote, FIELD } from './ui'
import { useStockAccess } from './StockAccess'

interface Props {
  movements: StockMovementRow[]
  hasMore: boolean
  limit: number
  nextLimit: number
  /** The page already shows as many rows as it will; older ones are export-only. */
  atMax: boolean
  /** Current server-side filters ('' = all). */
  type: string
  days: string
}

function historyHref(base: string, params: { type: string; days: string; limit?: number }) {
  const page = `${base}/history`
  const q = new URLSearchParams()
  if (params.type) q.set('type', params.type)
  if (params.days) q.set('days', params.days)
  if (params.limit) q.set('limit', String(params.limit))
  const s = q.toString()
  return s ? `${page}?${s}` : page
}

export default function StockHistory({ movements, hasMore, limit, nextLimit, atMax, type, days }: Props) {
  const router = useRouter()
  const { isAdmin, base } = useStockAccess()
  const [search, setSearch] = useState('')
  const [filtering, startFiltering] = useTransition()
  const [exporting, startExport] = useTransition()
  const [exportNote, setExportNote] = useState('')
  const [exportError, setExportError] = useState('')

  // Type and date are filtered on the server, so paging and export cover every matching row.
  const setFilter = (next: { type?: string; days?: string }) => {
    setExportNote('')
    setExportError('')
    startFiltering(() => {
      router.push(historyHref(base, { type, days, ...next }), { scroll: false })
    })
  }

  const filtered = useMemo(() => movements.filter((m) => movementMatches(m, search)), [movements, search])

  const exportCsv = () => {
    setExportNote('')
    setExportError('')
    startExport(async () => {
      const res = await exportStockHistory(type, days)
      if (res.error || !res.rows) {
        setExportError(res.error ?? 'Could not export the history.')
        return
      }
      const rows = res.rows.filter((m) => movementMatches(m, search))
      if (rows.length === 0) {
        setExportNote('Nothing matches these filters, so there was nothing to export.')
        return
      }
      const headers = ['Date', 'Item', 'Code', 'Type', 'Change', 'Quantity after', 'Unit', 'Note', 'Reference', 'By']
      downloadCsv(`stock-history-${new Date().toISOString().slice(0, 10)}.csv`, [
        headers,
        ...rows.map((m) => [
          new Date(m.created_at).toLocaleString('en-GB'),
          m.item?.name, m.item?.sku, MOVEMENT_LABELS[m.type], m.change, m.quantity_after, m.item?.unit,
          m.note, m.reference, m.person?.name || m.person?.email,
        ]),
      ])
      if (res.truncated) {
        setExportNote(`Exported the newest ${rows.length.toLocaleString('en-GB')} movements. Pick a date range to export older ones.`)
      }
    })
  }

  return (
    <div className="space-y-4">
      <div className={`bg-white border border-gray-100 shadow-sm rounded-[3px] p-3 grid grid-cols-1 gap-2 ${
        isAdmin ? 'md:grid-cols-[1fr_auto_auto_auto]' : 'md:grid-cols-[1fr_auto_auto]'
      }`}>
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${FIELD} pl-9`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item, note, reference or person…"
          />
        </div>
        <select
          className={FIELD}
          value={type}
          onChange={(e) => setFilter({ type: e.target.value })}
          disabled={filtering}
          aria-label="Type"
        >
          <option value="">All movements</option>
          {(Object.keys(MOVEMENT_LABELS) as StockMovementType[]).map((t) => (
            <option key={t} value={t}>{MOVEMENT_LABELS[t]}</option>
          ))}
        </select>
        <select
          className={FIELD}
          value={days}
          onChange={(e) => setFilter({ days: e.target.value })}
          disabled={filtering}
          aria-label="Date range"
        >
          {HISTORY_RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {isAdmin && (
          <button type="button" className={BTN_SECONDARY} onClick={exportCsv} disabled={exporting || movements.length === 0}>
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Export
          </button>
        )}
      </div>

      {exportError && <ErrorNote message={exportError} />}
      {exportNote && <p className="text-sm text-gray-600">{exportNote}</p>}

      <div className={`bg-white border border-gray-100 shadow-sm rounded-[3px] ${filtering ? 'opacity-60' : ''}`}>
        <h3 className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 font-bold text-gray-900 text-sm">
          <History className="w-4 h-4 text-gray-400" />
          Every stock movement
          <span className="text-gray-400 font-normal">
            ({filtered.length.toLocaleString('en-GB')}{hasMore ? ' newest shown' : ''})
          </span>
          {filtering && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
        </h3>
        <MovementList movements={filtered} showItem />
      </div>

      {hasMore && !atMax && (
        <div className="text-center">
          <Link href={historyHref(base, { type, days, limit: nextLimit })} scroll={false} className={BTN_SECONDARY}>
            Load older movements
          </Link>
        </div>
      )}
      {hasMore && atMax && (
        <p className="text-center text-sm text-gray-500">
          Showing the newest {limit.toLocaleString('en-GB')} movements. Use a date range or Export to see older ones.
        </p>
      )}
    </div>
  )
}
