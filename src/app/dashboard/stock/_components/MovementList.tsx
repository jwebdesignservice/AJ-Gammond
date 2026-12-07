'use client'

import Link from 'next/link'
import {
  ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, PackagePlus, SlidersHorizontal,
} from 'lucide-react'
import { MOVEMENT_LABELS, StockMovementRow, StockMovementType, formatChange, formatQty } from '@/lib/stock'
import { useStockAccess } from './StockAccess'

const ICONS: Record<StockMovementType, { icon: typeof ArrowDownToLine; className: string }> = {
  initial: { icon: PackagePlus,       className: 'bg-gray-100 text-gray-600' },
  in:      { icon: ArrowDownToLine,   className: 'bg-green-50 text-green-600' },
  out:     { icon: ArrowUpFromLine,   className: 'bg-red-50 text-red-600' },
  adjust:  { icon: SlidersHorizontal, className: 'bg-blue-50 text-blue-600' },
  count:   { icon: ClipboardCheck,    className: 'bg-[#1B4332]/10 text-[#1B4332]' },
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Shared history list used on an item's page and the full history tab. */
export default function MovementList({
  movements, showItem = false,
}: { movements: StockMovementRow[]; showItem?: boolean }) {
  const { base } = useStockAccess()

  if (movements.length === 0) {
    return <p className="text-sm text-gray-500 text-center py-10">No stock movements yet.</p>
  }

  return (
    <ul className="divide-y divide-gray-50">
      {movements.map((m) => {
        const { icon: Icon, className } = ICONS[m.type]
        const unit = m.item?.unit ?? ''
        return (
          <li key={m.id} className="flex items-start gap-3 px-4 py-3">
            <div className={`w-8 h-8 rounded-[3px] flex items-center justify-center flex-shrink-0 ${className}`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                {showItem && m.item && (
                  <Link href={`${base}/${m.item.id}`} className="font-semibold text-gray-900 hover:underline">
                    {m.item.name}
                  </Link>
                )}
                <span className={showItem ? 'text-sm text-gray-500' : 'text-sm font-semibold text-gray-900'}>
                  {MOVEMENT_LABELS[m.type]}
                </span>
                {m.reference && <span className="text-xs text-gray-500">· {m.reference}</span>}
              </div>
              {m.note && m.note !== 'Opening stock' && <p className="text-sm text-gray-600 mt-0.5">{m.note}</p>}
              <p className="text-xs text-gray-400 mt-0.5">
                {when(m.created_at)}
                {m.person && ` · ${m.person.name || m.person.email}`}
              </p>
            </div>
            <div className="text-right flex-shrink-0">
              <p
                className={`font-bold tabular-nums ${
                  m.change > 0 ? 'text-green-600' : m.change < 0 ? 'text-red-600' : 'text-gray-400'
                }`}
              >
                {m.type === 'count' && m.change === 0 ? 'Correct' : formatChange(m.change)}
              </p>
              <p className="text-xs text-gray-400 tabular-nums">
                = {formatQty(m.quantity_after)} {unit}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
