import { AlertTriangle, CircleCheck, CircleSlash, Database } from 'lucide-react'
import type { StockStatus } from '@/lib/stock'

/** Shared input styling for the stock screens (compact, matches the holiday admin). */
export const FIELD =
  'h-10 w-full rounded-[3px] border border-gray-200 bg-white px-3 text-sm text-gray-900 placeholder-gray-400 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent disabled:bg-gray-50 disabled:text-gray-500'

export const LABEL = 'block text-xs font-semibold text-gray-600 mb-1.5'

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[3px] bg-[#1B4332] text-white text-sm font-semibold ' +
  'hover:bg-[#2D6A4F] transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm'

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[3px] bg-white border border-gray-200 text-gray-700 text-sm font-semibold ' +
  'hover:bg-gray-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm'

export const BTN_DANGER =
  'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[3px] bg-red-600 text-white text-sm font-semibold ' +
  'hover:bg-red-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-sm'

const STATUS: Record<StockStatus, { label: string; className: string; icon: typeof CircleCheck }> = {
  ok:  { label: 'In stock',     className: 'bg-green-50 text-green-700 border-green-200', icon: CircleCheck },
  low: { label: 'Low stock',    className: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertTriangle },
  out: { label: 'Out of stock', className: 'bg-red-50 text-red-700 border-red-200',       icon: CircleSlash },
}

export function StockStatusBadge({ status }: { status: StockStatus }) {
  const { label, className, icon: Icon } = STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-full whitespace-nowrap ${className}`}>
      <Icon className="w-3 h-3" />
      {label}
    </span>
  )
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null
  return (
    <p className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-[3px] px-3 py-2">
      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
      {message}
    </p>
  )
}

/** Shown in place of the stock screens until the database migration has been run. */
export function SetupNotice() {
  return (
    <div className="card text-center py-12 max-w-xl mx-auto">
      <div className="w-14 h-14 bg-amber-50 rounded-[3px] flex items-center justify-center mx-auto mb-4">
        <Database className="w-7 h-7 text-amber-600" />
      </div>
      <h2 className="font-bold text-gray-900 mb-1">The stock counter needs one setup step</h2>
      <p className="text-sm text-gray-500">
        Run <code className="px-1 py-0.5 bg-gray-100 rounded-[3px] text-gray-700">supabase/migrations/007_stock_counter.sql</code> in
        the Supabase SQL Editor to create the stock tables, then refresh this page.
      </p>
    </div>
  )
}
