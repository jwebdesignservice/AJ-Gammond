'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Plus, Upload, Download, Search, Package, PoundSterling, AlertTriangle, CircleSlash,
  ArrowDownToLine, ArrowUpFromLine, MoreHorizontal, Pencil, SlidersHorizontal,
  ClipboardCheck, Archive, ArchiveRestore, Trash2, ChevronRight, MapPin, Tag, X,
} from 'lucide-react'
import {
  StockCategory, StockItem, StockLocation, csvCell, formatMoney, formatQty, stockStatus,
} from '@/lib/stock'
import { setStockItemArchived } from '../actions'
import ItemFormModal from './ItemFormModal'
import MovementModal, { MovementKind } from './MovementModal'
import ImportModal from './ImportModal'
import DeleteItemModal from './DeleteItemModal'
import { BTN_PRIMARY, BTN_SECONDARY, FIELD, StockStatusBadge } from './ui'

type StatusFilter = 'all' | 'ok' | 'low' | 'out' | 'archived'
type SortKey = 'name' | 'qty-asc' | 'qty-desc' | 'value-desc' | 'updated'

interface Props {
  items: StockItem[]
  categories: StockCategory[]
  locations: StockLocation[]
}

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; item: StockItem }
  | { kind: 'move'; item: StockItem; type: MovementKind }
  | { kind: 'delete'; item: StockItem }
  | { kind: 'import' }
  | null

const value = (i: StockItem) => (i.unit_cost === null ? 0 : i.quantity * i.unit_cost)

/**
 * Quantity with its unit, plus a bar against the reorder level: the bar is
 * full at twice the reorder level, amber when low and red when empty.
 */
function StockLevel({ item }: { item: StockItem }) {
  const status = stockStatus(item)
  const target = item.min_quantity ? item.min_quantity * 2 : null
  const pct = target ? Math.min(100, (item.quantity / target) * 100) : null
  const tone = status === 'out' ? 'bg-red-500' : status === 'low' ? 'bg-amber-500' : 'bg-green-600'
  return (
    <div className="ml-auto w-28">
      <p className="text-right tabular-nums leading-none">
        <span className="text-base font-bold text-gray-900">{formatQty(item.quantity)}</span>{' '}
        <span className="text-xs text-gray-500">{item.unit}</span>
      </p>
      {pct !== null && (
        <div
          className="mt-2 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden"
          title={`Reorder at ${formatQty(item.min_quantity)} ${item.unit}`}
        >
          <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

/** Per-row "more" menu. Fixed-positioned so the table's scroll box cannot clip it. */
function RowMenu({
  item, onAction,
}: {
  item: StockItem
  onAction: (action: 'adjust' | 'count' | 'edit' | 'archive' | 'restore' | 'delete') => void
}) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [pos])

  const open = () => {
    const r = buttonRef.current!.getBoundingClientRect()
    const menuHeight = 260
    const top = r.bottom + menuHeight > window.innerHeight ? r.top - menuHeight - 4 : r.bottom + 4
    setPos({ top: Math.max(8, top), right: window.innerWidth - r.right })
  }

  const entries: { action: Parameters<typeof onAction>[0]; label: string; icon: typeof Pencil; danger?: boolean }[] = [
    { action: 'adjust', label: 'Adjust quantity', icon: SlidersHorizontal },
    { action: 'count',  label: 'Set counted quantity', icon: ClipboardCheck },
    { action: 'edit',   label: 'Edit details', icon: Pencil },
    item.archived
      ? { action: 'restore', label: 'Restore from archive', icon: ArchiveRestore }
      : { action: 'archive', label: 'Archive', icon: Archive },
    { action: 'delete', label: 'Delete…', icon: Trash2, danger: true },
  ]

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (pos ? setPos(null) : open())}
        className="p-2 rounded-[3px] text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        aria-label={`More actions for ${item.name}`}
        aria-haspopup="menu"
        aria-expanded={!!pos}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {pos && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div
            role="menu"
            className="fixed z-50 w-56 bg-white border border-gray-200 rounded-[3px] shadow-lg py-1"
            style={{ top: pos.top, right: pos.right }}
          >
            <Link
              href={`/dashboard/admin/stock/${item.id}`}
              className="flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              role="menuitem"
            >
              <ChevronRight className="w-4 h-4 text-gray-400" />
              View item &amp; history
            </Link>
            {entries.map(({ action, label, icon: Icon, danger }) => (
              <button
                key={action}
                type="button"
                role="menuitem"
                onClick={() => { setPos(null); onAction(action) }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left hover:bg-gray-50 ${
                  danger ? 'text-red-600' : 'text-gray-700'
                }`}
              >
                <Icon className={`w-4 h-4 ${danger ? 'text-red-500' : 'text-gray-400'}`} />
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

export default function StockItems({ items, categories, locations }: Props) {
  const router = useRouter()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [location, setLocation] = useState('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [, startTransition] = useTransition()

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])
  const locationName = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])

  const live = items.filter((i) => !i.archived)
  const stats = {
    count: live.length,
    value: live.reduce((total, i) => total + value(i), 0),
    low: live.filter((i) => stockStatus(i) === 'low').length,
    out: live.filter((i) => stockStatus(i) === 'out').length,
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = items.filter((i) => {
      if (status === 'archived' ? !i.archived : i.archived) return false
      if (status !== 'all' && status !== 'archived' && stockStatus(i) !== status) return false
      if (category === 'none' ? i.category_id : category !== 'all' && i.category_id !== category) return false
      if (location === 'none' ? i.location_id : location !== 'all' && i.location_id !== location) return false
      if (!q) return true
      return [i.name, i.sku, i.description, i.supplier, categoryName.get(i.category_id ?? ''), locationName.get(i.location_id ?? '')]
        .some((field) => field?.toLowerCase().includes(q))
    })
    const sorted = [...list]
    sorted.sort((a, b) => {
      switch (sort) {
        case 'qty-asc': return a.quantity - b.quantity
        case 'qty-desc': return b.quantity - a.quantity
        case 'value-desc': return value(b) - value(a)
        case 'updated': return b.updated_at.localeCompare(a.updated_at)
        default: return a.name.localeCompare(b.name)
      }
    })
    return sorted
  }, [items, search, status, category, location, sort, categoryName, locationName])

  const filtersActive = search !== '' || category !== 'all' || location !== 'all' || status !== 'all'
  const clearFilters = () => { setSearch(''); setCategory('all'); setLocation('all'); setStatus('all') }

  const exportCsv = () => {
    const headers = ['Name', 'Code', 'Category', 'Location', 'Unit', 'Quantity', 'Reorder level', 'Unit cost', 'Stock value', 'Status', 'Supplier', 'Description', 'Notes']
    const rows = filtered.map((i) => [
      i.name, i.sku, categoryName.get(i.category_id ?? '') ?? '', locationName.get(i.location_id ?? '') ?? '',
      i.unit, i.quantity, i.min_quantity ?? '', i.unit_cost ?? '', i.unit_cost === null ? '' : value(i).toFixed(2),
      i.archived ? 'Archived' : { ok: 'In stock', low: 'Low stock', out: 'Out of stock' }[stockStatus(i)],
      i.supplier, i.description, i.notes,
    ])
    const csv = [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `stock-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const onRowAction = (item: StockItem, action: 'adjust' | 'count' | 'edit' | 'archive' | 'restore' | 'delete') => {
    if (action === 'adjust' || action === 'count') setDialog({ kind: 'move', item, type: action })
    if (action === 'edit') setDialog({ kind: 'edit', item })
    if (action === 'delete') setDialog({ kind: 'delete', item })
    if (action === 'archive' || action === 'restore') {
      startTransition(async () => {
        const result = await setStockItemArchived(item.id, action === 'archive')
        if (result.error) alert(result.error)
        router.refresh()
      })
    }
  }

  const statTiles: { key: StatusFilter; label: string; value: string | number; icon: typeof Package; tone: string; bg: string }[] = [
    { key: 'all', label: 'Items in stock list', value: stats.count,               icon: Package,       tone: 'text-gray-900',  bg: 'bg-gray-100' },
    { key: 'all', label: 'Stock value',         value: formatMoney(stats.value),  icon: PoundSterling, tone: 'text-[#1B4332]', bg: 'bg-[#1B4332]/10' },
    { key: 'low', label: 'Low stock',           value: stats.low,                 icon: AlertTriangle, tone: 'text-amber-600', bg: 'bg-amber-50' },
    { key: 'out', label: 'Out of stock',        value: stats.out,                 icon: CircleSlash,   tone: 'text-red-600',   bg: 'bg-red-50' },
  ]

  // A render helper rather than a nested component, so React keeps the rows stable.
  const quickButtons = (item: StockItem) => (
    <div className="flex items-center justify-end gap-1">
      <div className="inline-flex rounded-[3px] border border-gray-200 bg-white shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setDialog({ kind: 'move', item, type: 'in' })}
          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors"
          title="Receive stock"
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
          In
        </button>
        <button
          type="button"
          onClick={() => setDialog({ kind: 'move', item, type: 'out' })}
          disabled={item.quantity <= 0}
          className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-gray-700 border-l border-gray-200 hover:bg-red-50 hover:text-red-700 transition-colors disabled:text-gray-300 disabled:hover:bg-transparent disabled:cursor-not-allowed"
          title="Use / issue stock"
        >
          <ArrowUpFromLine className="w-3.5 h-3.5" />
          Out
        </button>
      </div>
      <RowMenu item={item} onAction={(a) => onRowAction(item, a)} />
    </div>
  )

  return (
    <div className="space-y-5">
      {/* Summary — the alert tiles double as quick filters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statTiles.map((t) => {
          const clickable = t.key !== 'all'
          const selected = clickable && status === t.key
          const Icon = t.icon
          return (
            <button
              key={t.label}
              type="button"
              disabled={!clickable}
              onClick={() => setStatus(selected ? 'all' : t.key)}
              className={`text-left bg-white shadow-sm border rounded-[3px] p-3 sm:p-4 flex items-center gap-3 transition-colors ${
                selected ? 'border-[#1B4332] ring-1 ring-[#1B4332]' : 'border-gray-100'
              } ${clickable ? 'hover:border-gray-300 cursor-pointer' : 'cursor-default'}`}
            >
              <div className={`w-9 h-9 rounded-[3px] ${t.bg} flex items-center justify-center flex-shrink-0`}>
                <Icon className={`w-4 h-4 ${t.tone}`} />
              </div>
              <div className="min-w-0">
                <p className={`text-lg sm:text-xl font-bold leading-none truncate ${t.tone}`}>{t.value}</p>
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mt-1">{t.label}</p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] p-3 space-y-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              className={`${FIELD} pl-9`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, supplier, category…"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" className={`${BTN_SECONDARY} flex-1 md:flex-none`} onClick={() => setDialog({ kind: 'import' })}>
              <Upload className="w-4 h-4" />
              Import
            </button>
            <button type="button" className={`${BTN_SECONDARY} flex-1 md:flex-none`} onClick={exportCsv} disabled={filtered.length === 0}>
              <Download className="w-4 h-4" />
              Export
            </button>
            <button type="button" className={`${BTN_PRIMARY} flex-1 md:flex-none`} onClick={() => setDialog({ kind: 'add' })}>
              <Plus className="w-4 h-4" />
              Add item
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <select className={FIELD} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="none">No category</option>
          </select>
          <select className={FIELD} value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location">
            <option value="all">All locations</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value="none">No location</option>
          </select>
          <select className={FIELD} value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} aria-label="Status">
            <option value="all">Any status</option>
            <option value="ok">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="archived">Archived</option>
          </select>
          <select className={FIELD} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort">
            <option value="name">Name A–Z</option>
            <option value="qty-asc">Lowest quantity first</option>
            <option value="qty-desc">Highest quantity first</option>
            <option value="value-desc">Highest value first</option>
            <option value="updated">Recently changed</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-600 px-0.5">
        <p>
          Showing <span className="font-bold text-gray-900">{filtered.length}</span> of {status === 'archived' ? items.length - live.length : live.length}{' '}
          {status === 'archived' ? 'archived ' : ''}item{(status === 'archived' ? items.length - live.length : live.length) === 1 ? '' : 's'}
        </p>
        {filtersActive && (
          <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 text-[#1B4332] font-semibold hover:underline">
            <X className="w-3.5 h-3.5" />
            Clear filters
          </button>
        )}
      </div>

      {/* List */}
      {items.length === 0 ? (
        <div className="card text-center py-14">
          <div className="w-16 h-16 bg-[#1B4332]/10 rounded-[3px] flex items-center justify-center mx-auto mb-4">
            <Package className="w-8 h-8 text-[#1B4332]" />
          </div>
          <h3 className="font-semibold text-gray-900 mb-1">No stock items yet</h3>
          <p className="text-gray-500 text-sm mb-6 max-w-sm mx-auto">
            Add your products one at a time, or import them all at once from a spreadsheet.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className={BTN_PRIMARY} onClick={() => setDialog({ kind: 'add' })}>
              <Plus className="w-4 h-4" />
              Add your first item
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={() => setDialog({ kind: 'import' })}>
              <Upload className="w-4 h-4" />
              Import from spreadsheet
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-12">
          <Search className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-600">No items match these filters.</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white border border-gray-100 shadow-sm rounded-[3px] overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-2.5 text-left font-semibold">Item</th>
                  <th className="px-4 py-2.5 text-left font-semibold w-[18%]">Category &amp; location</th>
                  <th className="px-4 py-2.5 text-left font-semibold w-36">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold w-36">In stock</th>
                  <th className="px-4 py-2.5 text-right font-semibold w-28">Reorder at</th>
                  <th className="px-4 py-2.5 text-right font-semibold w-32">Value</th>
                  <th className="px-4 py-2.5 w-44"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((item) => {
                  const category = categoryName.get(item.category_id ?? '')
                  const place = locationName.get(item.location_id ?? '')
                  return (
                    <tr key={item.id} className={`hover:bg-gray-50/70 transition-colors ${item.archived ? 'opacity-60' : ''}`}>
                      <td className="px-4 py-3.5 align-middle">
                        <Link
                          href={`/dashboard/admin/stock/${item.id}`}
                          className="font-semibold text-gray-900 hover:text-[#1B4332] hover:underline"
                        >
                          {item.name}
                        </Link>
                        {(item.sku || item.description) && (
                          <div className="flex items-center gap-2 mt-1 min-w-0">
                            {item.sku && (
                              <span className="px-1.5 py-0.5 text-[11px] font-mono font-medium text-gray-600 bg-gray-100 rounded-[3px] flex-shrink-0">
                                {item.sku}
                              </span>
                            )}
                            {item.description && (
                              <span className="text-xs text-gray-500 truncate">{item.description}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <div className="space-y-1 text-[13px]">
                          <p className="flex items-center gap-1.5 text-gray-700 min-w-0">
                            <Tag className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                            <span className="truncate">{category ?? <span className="text-gray-300">No category</span>}</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-gray-500 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                            <span className="truncate">{place ?? <span className="text-gray-300">No location</span>}</span>
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        {item.archived ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-full bg-gray-100 text-gray-600 border-gray-200">
                            <Archive className="w-3 h-3" />
                            Archived
                          </span>
                        ) : (
                          <StockStatusBadge status={stockStatus(item)} />
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle">
                        <StockLevel item={item} />
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right tabular-nums">
                        {item.min_quantity === null ? (
                          <span className="text-gray-300">—</span>
                        ) : (
                          <span className="text-gray-700">
                            {formatQty(item.min_quantity)} <span className="text-xs text-gray-400">{item.unit}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle text-right tabular-nums">
                        {item.unit_cost === null ? (
                          <span className="text-gray-300">—</span>
                        ) : (
                          <>
                            <p className="font-semibold text-gray-900">{formatMoney(value(item))}</p>
                            <p className="text-[11px] text-gray-400">{formatMoney(item.unit_cost)} each</p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-middle">{quickButtons(item)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Phone cards */}
          <div className="md:hidden space-y-2.5">
            {filtered.map((item) => {
              const s = stockStatus(item)
              return (
                <div key={item.id} className={`bg-white border border-gray-100 shadow-sm rounded-[3px] p-4 ${item.archived ? 'opacity-60' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/dashboard/admin/stock/${item.id}`} className="min-w-0">
                      <p className="font-semibold text-gray-900 leading-snug">{item.name}</p>
                      {item.sku && <p className="text-xs text-gray-500">{item.sku}</p>}
                    </Link>
                    <div className="text-right flex-shrink-0">
                      <p className="text-lg font-bold text-gray-900 leading-none tabular-nums">{formatQty(item.quantity)}</p>
                      <p className="text-xs text-gray-500">{item.unit}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-gray-500">
                    {!item.archived && <StockStatusBadge status={s} />}
                    {item.category_id && (
                      <span className="inline-flex items-center gap-1"><Tag className="w-3 h-3" />{categoryName.get(item.category_id)}</span>
                    )}
                    {item.location_id && (
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{locationName.get(item.location_id)}</span>
                    )}
                  </div>
                  <div className="flex justify-end mt-3 pt-3 border-t border-gray-50">
                    {quickButtons(item)}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {dialog?.kind === 'add' && (
        <ItemFormModal categories={categories} locations={locations} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'edit' && (
        <ItemFormModal item={dialog.item} categories={categories} locations={locations} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'move' && (
        <MovementModal item={dialog.item} initialKind={dialog.type} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'delete' && <DeleteItemModal item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && <ImportModal onClose={() => setDialog(null)} />}
    </div>
  )
}
