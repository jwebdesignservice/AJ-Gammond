'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Loader2, SlidersHorizontal, ArrowRight } from 'lucide-react'
import { StockItem, formatQty } from '@/lib/stock'
import { recordStockMovement } from '../actions'
import Modal from './Modal'
import { BTN_PRIMARY, BTN_SECONDARY, ErrorNote, FIELD, LABEL } from './ui'

export type MovementKind = 'in' | 'out' | 'adjust' | 'count'

const KINDS: { value: MovementKind; label: string; icon: typeof ArrowDownToLine; hint: string }[] = [
  { value: 'in',     label: 'Receive',   icon: ArrowDownToLine,   hint: 'Stock delivered or returned to the yard' },
  { value: 'out',    label: 'Use',       icon: ArrowUpFromLine,   hint: 'Taken out for a job, machine or site' },
  { value: 'adjust', label: 'Adjust',    icon: SlidersHorizontal, hint: 'Correct the figure: damaged, lost, found…' },
  { value: 'count',  label: 'Set count', icon: ClipboardCheck,    hint: 'Enter what is physically there now' },
]

interface Props {
  item: StockItem
  initialKind?: MovementKind
  onClose: () => void
}

export default function MovementModal({ item, initialKind = 'in', onClose }: Props) {
  const router = useRouter()
  const [kind, setKind] = useState<MovementKind>(initialKind)
  const [quantity, setQuantity] = useState('')
  const [direction, setDirection] = useState<'add' | 'remove'>('remove')
  const [note, setNote] = useState('')
  const [reference, setReference] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const amount = Number(quantity.replace(/,/g, ''))
  const valid = quantity.trim() !== '' && Number.isFinite(amount) && amount >= 0

  // What the stock will read afterwards, for the preview line.
  let after: number | null = null
  if (valid) {
    if (kind === 'in') after = item.quantity + amount
    if (kind === 'out') after = item.quantity - amount
    if (kind === 'adjust') after = item.quantity + (direction === 'add' ? amount : -amount)
    if (kind === 'count') after = amount
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const signed = kind === 'adjust' && direction === 'remove' ? -amount : amount
    startTransition(async () => {
      const result = await recordStockMovement(item.id, kind, kind === 'adjust' ? signed : quantity, note, reference)
      if (result.error) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  const active = KINDS.find((k) => k.value === kind)!

  return (
    <Modal
      title={item.name}
      icon={active.icon}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={BTN_SECONDARY} onClick={onClose} disabled={pending}>Cancel</button>
          <button type="submit" form="stock-movement-form" className={BTN_PRIMARY} disabled={pending || !valid}>
            {pending && <Loader2 className="w-4 h-4 animate-spin" />}
            Save
          </button>
        </>
      }
    >
      <form id="stock-movement-form" onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-4 gap-1 p-1 bg-gray-100 rounded-[3px]">
          {KINDS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => { setKind(value); setError('') }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 py-2 rounded-[3px] text-xs sm:text-[13px] font-semibold transition-colors ${
                kind === value ? 'bg-white text-[#1B4332] shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500 -mt-2">{active.hint}</p>

        {kind === 'adjust' && (
          <div className="flex gap-2">
            {(['remove', 'add'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={`flex-1 h-9 rounded-[3px] border text-sm font-semibold transition-colors ${
                  direction === d
                    ? d === 'add'
                      ? 'border-green-600 bg-green-50 text-green-700'
                      : 'border-red-500 bg-red-50 text-red-700'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >
                {d === 'add' ? '＋ Add to stock' : '− Take off stock'}
              </button>
            ))}
          </div>
        )}

        <div>
          <label className={LABEL}>
            {kind === 'count' ? 'Counted quantity' : 'Quantity'} ({item.unit})
          </label>
          <input
            className={`${FIELD} h-12 text-lg font-semibold`}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoFocus
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[3px] bg-gray-50 border border-gray-100 px-4 py-3 text-sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Now</p>
            <p className="font-bold text-gray-900">{formatQty(item.quantity)} {item.unit}</p>
          </div>
          <ArrowRight className="w-4 h-4 text-gray-300" />
          <div className="text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">After</p>
            <p className={`font-bold ${after !== null && after < 0 ? 'text-red-600' : 'text-[#1B4332]'}`}>
              {after === null ? '—' : `${formatQty(after)} ${item.unit}`}
            </p>
          </div>
        </div>
        {after !== null && after < 0 && (
          <p className="text-xs text-red-600 -mt-2">That is more than is in stock.</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={LABEL}>
              {kind === 'adjust' ? 'Reason *' : 'Note'}
            </label>
            <input
              className={FIELD}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={kind === 'adjust' ? 'e.g. Damaged in transit' : 'Optional'}
            />
          </div>
          <div>
            <label className={LABEL}>
              {kind === 'in' ? 'Delivery / PO ref' : kind === 'out' ? 'Job, site or machine' : 'Reference'}
            </label>
            <input
              className={FIELD}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>

        <ErrorNote message={error} />
      </form>
    </Modal>
  )
}
