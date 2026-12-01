'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search, Printer, Eraser, CheckCircle2, Loader2, ClipboardCheck, Equal, Info,
} from 'lucide-react'
import {
  StockCategory, StockItem, StockLocation, StockTake as StockTakeRow, formatChange, formatQty,
} from '@/lib/stock'
import { applyStockTake } from '../actions'
import Modal from './Modal'
import { BTN_PRIMARY, BTN_SECONDARY, ErrorNote, FIELD } from './ui'

const DRAFT_KEY = 'aj-gammond:stock-take-draft'

interface Props {
  items: StockItem[]
  categories: StockCategory[]
  locations: StockLocation[]
  recentTakes: StockTakeRow[]
}

const parse = (v: string | undefined) => {
  if (v === undefined || v.trim() === '') return null
  const n = Number(v.replace(/,/g, ''))
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function StockTake({ items, categories, locations, recentTakes }: Props) {
  const router = useRouter()
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [location, setLocation] = useState('all')
  // "Only show items not counted yet" works from the list of items that were
  // uncounted when it was switched on. Filtering on the live counts instead
  // would hide a row on its first keystroke, so "12" would be saved as "1".
  const [uncountedIds, setUncountedIds] = useState<Set<string> | null>(null)
  const onlyUncounted = uncountedIds !== null
  const [confirming, setConfirming] = useState(false)
  const [done, setDone] = useState<{ counted: number; changed: number } | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // Restore a count in progress, so a long count survives a refresh or a dropped signal.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
      if (saved && typeof saved === 'object') {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off restore from localStorage after mount
        setCounts(saved.counts ?? {})
        setNote(saved.note ?? '')
      }
    } catch {
      // A corrupt draft is simply ignored.
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    if (!loaded) return
    const hasAny = Object.values(counts).some((v) => v.trim() !== '') || note.trim() !== ''
    if (hasAny) localStorage.setItem(DRAFT_KEY, JSON.stringify({ counts, note }))
    else localStorage.removeItem(DRAFT_KEY)
  }, [counts, note, loaded])

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])
  const locationName = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items
      .filter((i) => {
        if (category === 'none' ? i.category_id : category !== 'all' && i.category_id !== category) return false
        if (location === 'none' ? i.location_id : location !== 'all' && i.location_id !== location) return false
        if (uncountedIds && !uncountedIds.has(i.id)) return false
        if (!q) return true
        return [i.name, i.sku].some((f) => f?.toLowerCase().includes(q))
      })
      // Grouping by location matches how people walk round the yard;
      // items with no location come last.
      .sort((a, b) => {
        const la = locationName.get(a.location_id ?? '')
        const lb = locationName.get(b.location_id ?? '')
        if (la && !lb) return -1
        if (!la && lb) return 1
        return (la && lb ? la.localeCompare(lb) : 0) || a.name.localeCompare(b.name)
      })
  }, [items, search, category, location, uncountedIds, locationName])

  const snapshotUncounted = (from: Record<string, string>) =>
    new Set(items.filter((i) => (from[i.id] ?? '').trim() === '').map((i) => i.id))

  // Rows counted since the filter was switched on: still shown, until refreshed.
  const countedSinceFilter = uncountedIds
    ? [...uncountedIds].filter((id) => (counts[id] ?? '').trim() !== '').length
    : 0

  const entered = items
    .map((i) => ({ item: i, counted: parse(counts[i.id]) }))
    .filter((e) => e.counted !== null)
  const invalid = entered.filter((e) => Number.isNaN(e.counted))
  const differences = entered.filter((e) => !Number.isNaN(e.counted) && e.counted !== e.item.quantity)

  const setCount = (id: string, value: string) => setCounts((prev) => ({ ...prev, [id]: value }))

  const clearAll = () => {
    if (!confirm('Clear every count entered so far?')) return
    setCounts({})
    setNote('')
    if (uncountedIds) setUncountedIds(snapshotUncounted({}))
  }

  const apply = () => {
    setError('')
    startTransition(async () => {
      const result = await applyStockTake(
        note,
        entered.map((e) => ({ itemId: e.item.id, counted: counts[e.item.id] }))
      )
      if (result.error) {
        setError(result.error)
        setConfirming(false)
        return
      }
      setCounts({})
      setNote('')
      if (uncountedIds) setUncountedIds(snapshotUncounted({}))
      localStorage.removeItem(DRAFT_KEY)
      setConfirming(false)
      setDone({ counted: result.counted ?? entered.length, changed: result.changed ?? 0 })
      router.refresh()
    })
  }

  if (items.length === 0) {
    return (
      <div className="card text-center py-12">
        <ClipboardCheck className="w-10 h-10 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-600">Add some stock items first, then come back here to count them.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {done && (
        <div className="flex items-start gap-3 rounded-[3px] bg-green-50 border border-green-100 px-4 py-3 print:hidden">
          <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-green-800 flex-1">
            Stock take applied: <b>{done.counted}</b> item{done.counted === 1 ? '' : 's'} counted,{' '}
            <b>{done.changed}</b> corrected. Every change is in the History tab.
          </p>
          <button type="button" className="text-sm font-semibold text-green-800 hover:underline" onClick={() => setDone(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-[3px] bg-blue-50/60 border border-blue-100 px-4 py-3 text-sm text-blue-900 print:hidden">
        <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-blue-600" />
        <p>
          Enter what is physically on the shelf. Leave an item blank to skip it. Your counts are saved on this
          device as you go, and nothing changes until you press <b>Apply stock take</b>.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] p-3 grid grid-cols-1 md:grid-cols-4 gap-2 print:hidden">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input className={`${FIELD} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find an item…" />
        </div>
        <select className={FIELD} value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Location">
          <option value="all">All locations</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          <option value="none">No location</option>
        </select>
        <select className={FIELD} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          <option value="none">No category</option>
        </select>
        <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyUncounted}
                onChange={(e) => setUncountedIds(e.target.checked ? snapshotUncounted(counts) : null)}
                className="w-4 h-4 accent-[#1B4332]"
              />
              Only show items not counted yet
            </label>
            {countedSinceFilter > 0 && (
              <button
                type="button"
                className="text-sm font-semibold text-[#1B4332] hover:underline"
                onClick={() => setUncountedIds(snapshotUncounted(counts))}
              >
                Hide the {countedSinceFilter} just counted
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className={BTN_SECONDARY} onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print count sheet
            </button>
            <button type="button" className={BTN_SECONDARY} onClick={clearAll} disabled={entered.length === 0 && !note}>
              <Eraser className="w-4 h-4" />
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Print heading (only on paper) */}
      <div className="hidden print:block">
        <h2 className="text-xl font-bold">AJ Gammond: stock count sheet</h2>
        <p className="text-sm text-gray-600">
          Printed {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · Counted by: ____________________
        </p>
      </div>

      {/* Count sheet */}
      <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] overflow-hidden print:shadow-none print:border-gray-300">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-500">
              <th className="px-4 py-3 text-left font-semibold">Item</th>
              <th className="px-4 py-3 text-left font-semibold hidden sm:table-cell">Location</th>
              <th className="px-4 py-3 text-right font-semibold">Expected</th>
              <th className="px-4 py-3 text-right font-semibold w-36 sm:w-44">Counted</th>
              <th className="px-4 py-3 text-right font-semibold hidden sm:table-cell print:hidden">Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {visible.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-500">Nothing to show with these filters.</td></tr>
            )}
            {visible.map((item) => {
              const counted = parse(counts[item.id])
              const diff = counted === null || Number.isNaN(counted) ? null : counted - item.quantity
              return (
                <tr key={item.id} className={diff !== null && diff !== 0 ? 'bg-amber-50/40' : ''}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-gray-900">{item.name}</p>
                    <p className="text-xs text-gray-500">
                      {[item.sku, categoryName.get(item.category_id ?? '')].filter(Boolean).join(' · ') || '—'}
                      <span className="sm:hidden">{item.location_id ? ` · ${locationName.get(item.location_id)}` : ''}</span>
                    </p>
                  </td>
                  <td className="px-4 py-2.5 text-gray-600 hidden sm:table-cell">{locationName.get(item.location_id ?? '') ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-gray-700 whitespace-nowrap">
                    {formatQty(item.quantity)} <span className="text-gray-400">{item.unit}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1 print:hidden">
                      <button
                        type="button"
                        onClick={() => setCount(item.id, String(item.quantity))}
                        className="p-2 rounded-[3px] text-gray-300 hover:text-[#1B4332] hover:bg-gray-100"
                        title="Matches what is expected"
                        aria-label={`${item.name} matches the expected quantity`}
                      >
                        <Equal className="w-4 h-4" />
                      </button>
                      <input
                        className={`${FIELD} h-9 w-24 text-right tabular-nums ${
                          counted !== null && Number.isNaN(counted) ? 'border-red-400 ring-1 ring-red-400' : ''
                        }`}
                        value={counts[item.id] ?? ''}
                        onChange={(e) => setCount(item.id, e.target.value)}
                        inputMode="decimal"
                        placeholder="—"
                        aria-label={`Counted quantity for ${item.name}`}
                      />
                    </div>
                    <div className="hidden print:block border-b border-gray-400 h-6 ml-auto w-24" />
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold hidden sm:table-cell print:hidden">
                    {diff === null ? (
                      <span className="text-gray-300">—</span>
                    ) : diff === 0 ? (
                      <span className="text-green-600">✓</span>
                    ) : (
                      <span className={diff > 0 ? 'text-green-600' : 'text-red-600'}>{formatChange(diff)}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Summary / apply bar */}
      <div className="sticky bottom-0 lg:bottom-4 z-20 bg-white border border-gray-200 shadow-lg rounded-[3px] p-3 sm:p-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex gap-5 text-sm">
            <p><span className="font-bold text-gray-900 text-base">{entered.length}</span> <span className="text-gray-500">of {items.length} counted</span></p>
            <p><span className={`font-bold text-base ${differences.length ? 'text-amber-600' : 'text-gray-900'}`}>{differences.length}</span> <span className="text-gray-500">differences</span></p>
          </div>
          <input
            className={`${FIELD} md:flex-1`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for this stock take (optional), e.g. Month-end count"
          />
          <button
            type="button"
            className={BTN_PRIMARY}
            onClick={() => { setError(''); setConfirming(true) }}
            disabled={entered.length === 0 || invalid.length > 0 || pending}
          >
            <ClipboardCheck className="w-4 h-4" />
            Apply stock take
          </button>
        </div>
        {invalid.length > 0 && (
          <p className="text-xs text-red-600 mt-2">Fix the counts outlined in red: they must be numbers of zero or more.</p>
        )}
        {error && <div className="mt-2"><ErrorNote message={error} /></div>}
      </div>

      {/* Recent stock takes */}
      {recentTakes.length > 0 && (
        <div className="bg-white border border-gray-100 shadow-sm rounded-[3px] print:hidden">
          <h3 className="px-4 py-3 border-b border-gray-100 font-bold text-gray-900 text-sm">Recent stock takes</h3>
          <ul className="divide-y divide-gray-50">
            {recentTakes.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold text-gray-900">{when(t.created_at)}</p>
                  <p className="text-xs text-gray-500">
                    {t.person ? (t.person.name || t.person.email) : 'Unknown'}
                    {t.note ? ` · ${t.note}` : ''}
                  </p>
                </div>
                <p className="text-gray-600">
                  <b className="text-gray-900">{t.items_counted}</b> counted · <b className={t.items_changed ? 'text-amber-600' : 'text-gray-900'}>{t.items_changed}</b> corrected
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirming && (
        <Modal
          title="Apply stock take?"
          icon={ClipboardCheck}
          onClose={() => !pending && setConfirming(false)}
          width="sm:max-w-lg"
          footer={
            <>
              <button type="button" className={BTN_SECONDARY} onClick={() => setConfirming(false)} disabled={pending}>Back</button>
              <button type="button" className={BTN_PRIMARY} onClick={apply} disabled={pending}>
                {pending && <Loader2 className="w-4 h-4 animate-spin" />}
                Apply {entered.length} count{entered.length === 1 ? '' : 's'}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-gray-600">
            <p>
              <b className="text-gray-900">{entered.length}</b> item{entered.length === 1 ? '' : 's'} will be set to the
              counted figure. {differences.length === 0
                ? 'Everything matched, so no quantities change; the count is still recorded.'
                : `${differences.length} of them change:`}
            </p>
            {differences.length > 0 && (
              <ul className="max-h-60 overflow-y-auto border border-gray-100 rounded-[3px] divide-y divide-gray-50">
                {differences.map(({ item, counted }) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-gray-900 truncate">{item.name}</span>
                    <span className="tabular-nums whitespace-nowrap">
                      {formatQty(item.quantity)} → <b className="text-gray-900">{formatQty(counted)}</b>{' '}
                      <span className={(counted as number) > item.quantity ? 'text-green-600' : 'text-red-600'}>
                        ({formatChange((counted as number) - item.quantity)})
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
