'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plane, Clock } from 'lucide-react'
import {
  buildMonthGrid,
  WEEKDAY_LABELS,
  MONTH_NAMES,
  yearOptions,
  toISODate,
  parseISODate,
  isWorkingDay,
} from '@/lib/holidays'

const SELECT_CLASS =
  'h-9 rounded-[3px] border border-gray-200 bg-white px-2 text-sm font-semibold text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent cursor-pointer'

interface Props {
  start: string | null
  end: string | null
  /** Called with the new range. `end` is null while the user is mid-selection. */
  onSelect: (start: string, end: string | null) => void
  /** Existing booked days, ISO date -> status, drawn as a marker dot. */
  marked?: Record<string, 'pending' | 'approved'>
  /** Earliest selectable day. Defaults to today. */
  minISO?: string
}

/**
 * Month calendar for picking a holiday range: tap the first day, then the last.
 * Tapping again starts a fresh range. Weekends are shown but greyed, since
 * they are not deducted from the allowance.
 */
export default function HolidayCalendar({ start, end, onSelect, marked = {}, minISO }: Props) {
  const today = new Date()
  const initial = start ? parseISODate(start) : today
  const [view, setView] = useState({ year: initial.getFullYear(), month: initial.getMonth() })
  const [hover, setHover] = useState<string | null>(null)

  const min = minISO ?? toISODate(today)
  const todayISO = toISODate(today)
  const weeks = buildMonthGrid(view.year, view.month)

  const step = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
  }

  const handleClick = (iso: string) => {
    // No range yet, or a complete range: begin a new one.
    if (!start || (start && end)) return onSelect(iso, null)
    // Clicking before the start moves the start instead of inverting the range.
    if (iso < start) return onSelect(iso, null)
    onSelect(start, iso)
  }

  // While choosing the end date, preview the range under the cursor.
  const previewEnd = end ?? (start && hover && hover >= start ? hover : null)

  const inRange = (iso: string) =>
    !!start && !!previewEnd && iso >= start && iso <= previewEnd

  return (
    <div>
      {/* Month navigation — arrows for nearby months, dropdowns to jump ahead */}
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => step(-1)}
          className="w-9 h-9 rounded-[3px] border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors flex-shrink-0"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4 text-gray-600" />
        </button>

        {/* Deliberately not the shared .input class — it forces w-full, which
            collapses one select and stretches the other. */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          <select
            value={view.month}
            onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
            className={SELECT_CLASS + ' flex-1 min-w-0 sm:flex-none sm:w-[130px]'}
            aria-label="Month"
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i}>{name}</option>
            ))}
          </select>
          <select
            value={view.year}
            onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
            className={SELECT_CLASS + ' w-[76px] sm:w-[88px] flex-shrink-0'}
            aria-label="Year"
          >
            {yearOptions(view.year).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => step(1)}
          className="w-9 h-9 rounded-[3px] border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors flex-shrink-0"
          aria-label="Next month"
        >
          <ChevronRight className="w-4 h-4 text-gray-600" />
        </button>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d} className="text-center text-[10px] font-bold uppercase tracking-wide text-gray-400 py-1">
            {d.slice(0, 1)}
          </div>
        ))}
      </div>

      {/* Days */}
      <div className="space-y-1" onMouseLeave={() => setHover(null)}>
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1">
            {week.map((date, di) => {
              if (!date) return <div key={di} />

              const iso = toISODate(date)
              const disabled = iso < min
              const weekend = !isWorkingDay(date)
              const selected = inRange(iso)
              const isEdge = iso === start || iso === end
              const mark = marked[iso]

              return (
                <button
                  key={di}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleClick(iso)}
                  onMouseEnter={() => setHover(iso)}
                  aria-label={date.toLocaleDateString('en-GB', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
                  })}
                  aria-pressed={selected}
                  className={`relative aspect-square rounded-[3px] border text-sm font-medium transition-colors touch-manipulation
                    ${disabled
                      ? 'bg-gray-50 border-gray-100 text-gray-300 cursor-not-allowed'
                      : isEdge
                      ? 'bg-[#1B4332] border-[#1B4332] text-white font-bold'
                      : selected
                      ? 'bg-[#1B4332]/15 border-[#1B4332]/30 text-[#1B4332] font-semibold'
                      : mark === 'approved'
                      ? 'bg-green-100 border-green-300 text-green-800 font-bold hover:bg-green-200'
                      : mark === 'pending'
                      ? 'bg-amber-50 border-amber-300 text-amber-800 font-bold hover:bg-amber-100'
                      : weekend
                      ? 'bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100 hover:border-gray-300'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100 hover:border-gray-400'
                    }
                    ${iso === todayISO && !isEdge ? 'ring-1 ring-inset ring-[#1B4332]/40' : ''}`}
                >
                  {date.getDate()}

                  {/* Holiday tag. Stays visible (in white) when a new range is
                      drawn over an existing booking. */}
                  {mark && (
                    <span
                      title={mark === 'approved' ? 'Confirmed holiday' : 'Awaiting approval'}
                      className={`absolute top-1 right-1 w-4 h-4 rounded-[3px] flex items-center justify-center shadow-sm ${
                        isEdge || selected
                          ? 'bg-white/30'
                          : mark === 'approved'
                          ? 'bg-green-600'
                          : 'bg-amber-500'
                      }`}
                    >
                      {mark === 'approved'
                        ? <Plane className="w-2.5 h-2.5 text-white" />
                        : <Clock className="w-2.5 h-2.5 text-white" />}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {/* Key */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-gray-100 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-[3px] bg-green-600 flex items-center justify-center flex-shrink-0">
            <Plane className="w-2.5 h-2.5 text-white" />
          </span>
          Confirmed holiday
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-[3px] bg-amber-500 flex items-center justify-center flex-shrink-0">
            <Clock className="w-2.5 h-2.5 text-white" />
          </span>
          Awaiting approval
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-[3px] bg-[#1B4332]" /> Selecting
        </span>
        <span>Weekends are not deducted</span>
      </div>
    </div>
  )
}
