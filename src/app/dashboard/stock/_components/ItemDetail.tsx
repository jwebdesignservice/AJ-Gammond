'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft, ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal, ClipboardCheck, Pencil,
  Archive, ArchiveRestore, Trash2, Boxes, Bell, PoundSterling, Wallet, History,
} from 'lucide-react'
import {
  StockCategory, StockItem, StockLocation, StockMovementRow, formatMoney, formatQty, stockStatus,
} from '@/lib/stock'
import { setStockItemArchived } from '../actions'
import ItemFormModal from './ItemFormModal'
import MovementModal, { MovementKind } from './MovementModal'
import DeleteItemModal from './DeleteItemModal'
import MovementList from './MovementList'
import { BTN_PRIMARY, BTN_SECONDARY, ErrorNote, StockStatusBadge } from './ui'
import { useStockAccess } from './StockAccess'

interface Props {
  item: StockItem
  categories: StockCategory[]
  locations: StockLocation[]
  movements: StockMovementRow[]
  /** Received and used over the last 30 days, worked out on the server. */
  last30: { received: number; used: number }
}

type Dialog = { kind: 'edit' } | { kind: 'move'; type: MovementKind } | { kind: 'delete' } | null

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function ItemDetail({ item, categories, locations, movements, last30 }: Props) {
  const router = useRouter()
  const { isAdmin } = useStockAccess()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const status = stockStatus(item)
  const category = categories.find((c) => c.id === item.category_id)?.name
  const location = locations.find((l) => l.id === item.location_id)?.name
  const lastCount = movements.find((m) => m.type === 'count')

  const toggleArchive = () => {
    setError('')
    startTransition(async () => {
      const result = await setStockItemArchived(item.id, !item.archived)
      if (result.error) setError(result.error)
      router.refresh()
    })
  }

  const details: [string, React.ReactNode][] = [
    ['Code / SKU', item.sku],
    ['Category', category],
    ['Location', location],
    ['Unit', item.unit],
    ['Supplier', item.supplier],
    ['Description', item.description],
    ['Notes', item.notes],
    ['Last counted', lastCount ? date(lastCount.created_at) : 'Never'],
    ['Added', date(item.created_at)],
  ]

  const tiles = [
    { label: 'In stock',      value: `${formatQty(item.quantity)} ${item.unit}`, icon: Boxes, tone: 'text-gray-900', bg: 'bg-gray-100' },
    { label: 'Reorder level', value: item.min_quantity === null ? 'Not set' : `${formatQty(item.min_quantity)} ${item.unit}`, icon: Bell, tone: 'text-amber-600', bg: 'bg-amber-50' },
    // Costs are for admins only (operatives' pages never load them).
    ...(isAdmin
      ? [
          { label: 'Unit cost',   value: formatMoney(item.unit_cost), icon: PoundSterling, tone: 'text-gray-900', bg: 'bg-gray-100' },
          { label: 'Stock value', value: item.unit_cost === null ? '—' : formatMoney(item.quantity * item.unit_cost), icon: Wallet, tone: 'text-[#1B4332]', bg: 'bg-[#1B4332]/10' },
        ]
      : []),
  ]

  return (
    <div className="space-y-5">
      <Link href="/dashboard/stock" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-900">
        <ArrowLeft className="w-4 h-4" />
        All items
      </Link>

      {/* Title + actions */}
      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-gray-900">{item.name}</h2>
              {item.archived ? (
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-gray-100 text-gray-600 border border-gray-200">Archived</span>
              ) : (
                <StockStatusBadge status={status} />
              )}
            </div>
            {(item.sku || category) && (
              <p className="text-sm text-gray-500 mt-0.5">{[item.sku, category, location].filter(Boolean).join(' · ')}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BTN_SECONDARY} onClick={() => setDialog({ kind: 'edit' })}>
              <Pencil className="w-4 h-4" />
              Edit
            </button>
            {isAdmin && (
              <>
                <button type="button" className={BTN_SECONDARY} onClick={toggleArchive} disabled={pending}>
                  {item.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                  {item.archived ? 'Restore' : 'Archive'}
                </button>
                <button
                  type="button"
                  className={`${BTN_SECONDARY} text-red-600 hover:bg-red-50 hover:border-red-200`}
                  onClick={() => setDialog({ kind: 'delete' })}
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button type="button" className={BTN_PRIMARY} onClick={() => setDialog({ kind: 'move', type: 'in' })}>
            <ArrowDownToLine className="w-4 h-4" />
            Receive
          </button>
          <button
            type="button"
            className={BTN_PRIMARY}
            onClick={() => setDialog({ kind: 'move', type: 'out' })}
            disabled={item.quantity <= 0}
          >
            <ArrowUpFromLine className="w-4 h-4" />
            Use / issue
          </button>
          <button type="button" className={BTN_SECONDARY} onClick={() => setDialog({ kind: 'move', type: 'adjust' })}>
            <SlidersHorizontal className="w-4 h-4" />
            Adjust
          </button>
          <button type="button" className={BTN_SECONDARY} onClick={() => setDialog({ kind: 'move', type: 'count' })}>
            <ClipboardCheck className="w-4 h-4" />
            Set count
          </button>
        </div>
        <ErrorNote message={error} />
      </div>

      <div className={`grid gap-3 ${isAdmin ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2'}`}>
        {tiles.map(({ label, value, icon: Icon, tone, bg }) => (
          <div key={label} className="bg-white shadow-sm border border-gray-100 rounded-[3px] p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
            <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[3px] ${bg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-4 h-4 ${tone}`} />
            </div>
            <div className="min-w-0">
              <p className={`text-base sm:text-lg font-bold leading-tight truncate ${tone}`}>{value}</p>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mt-0.5">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Details */}
        <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] lg:col-span-1 h-fit">
          <h3 className="px-4 py-3 border-b border-gray-100 font-bold text-gray-900 text-sm">Details</h3>
          <dl className="divide-y divide-gray-50">
            {details.map(([label, val]) => (
              <div key={label} className="px-4 py-2.5 flex gap-3 text-sm">
                <dt className="w-28 flex-shrink-0 text-gray-500">{label}</dt>
                <dd className="text-gray-900 min-w-0 break-words whitespace-pre-line">{val || <span className="text-gray-300">—</span>}</dd>
              </div>
            ))}
          </dl>
          <div className="grid grid-cols-2 border-t border-gray-100 text-center">
            <div className="px-3 py-3 border-r border-gray-100">
              <p className="text-lg font-bold text-green-600 tabular-nums">{formatQty(last30.received)}</p>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">Received · 30 days</p>
            </div>
            <div className="px-3 py-3">
              <p className="text-lg font-bold text-red-600 tabular-nums">{formatQty(last30.used)}</p>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">Used · 30 days</p>
            </div>
          </div>
        </div>

        {/* History */}
        <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] lg:col-span-2">
          <h3 className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 font-bold text-gray-900 text-sm">
            <History className="w-4 h-4 text-gray-400" />
            Stock history
            <span className="text-gray-400 font-normal">({movements.length})</span>
          </h3>
          <MovementList movements={movements} />
        </div>
      </div>

      {dialog?.kind === 'edit' && (
        <ItemFormModal item={item} categories={categories} locations={locations} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'move' && (
        <MovementModal item={item} initialKind={dialog.type} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteItemModal item={item} onClose={() => setDialog(null)} redirectTo="/dashboard/stock" />
      )}
    </div>
  )
}
