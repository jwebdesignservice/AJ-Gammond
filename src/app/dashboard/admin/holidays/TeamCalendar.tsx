'use client'

import { useState, useEffect, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Plane, Clock, X, Plus, Loader2, UserPlus, Pencil } from 'lucide-react'
import { HolidayStatus } from '@/lib/types'
import {
  buildMonthGrid,
  WEEKDAY_LABELS,
  MONTH_NAMES,
  yearOptions,
  toISODate,
  isWorkingDay,
  formatRange,
  pluralDays,
  countWorkingDays,
  eachDate,
} from '@/lib/holidays'
import { createHolidayForUser } from './actions'

const SELECT_CLASS =
  'h-9 rounded-[3px] border border-gray-200 bg-white px-2 text-sm font-semibold text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent cursor-pointer'

const FIELD_CLASS =
  'w-full h-10 rounded-[3px] border border-gray-200 bg-white px-3 text-sm text-gray-900 ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent'

export interface CalendarEntry {
  userId: string
  name: string
  colour: string
  startISO: string
  endISO: string
  status: HolidayStatus
  days: number
  reason?: string | null
}

/**
 * Month view of who is off and when. Hovering a day reveals a + to book
 * holiday for someone on that date.
 */
export default function TeamCalendar({
  entries,
  employees,
  onEditEmployee,
}: {
  entries: CalendarEntry[]
  employees: { id: string; name: string }[]
  /** Jump to this employee's row on the Employees tab to amend the booking. */
  onEditEmployee?: (userId: string) => void
}) {
  const router = useRouter()
  const today = new Date()
  const [view, setView] = useState({ year: today.getFullYear(), month: today.getMonth() })
  const [popup, setPopup] = useState<{ entry: CalendarEntry; x: number; y: number } | null>(null)

  // Booking dialog
  const [booking, setBooking] = useState<{ start: string; end: string } | null>(null)
  const [employeeId, setEmployeeId] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, startSaving] = useTransition()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setPopup(null)
      setBooking(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const openPopup = (entry: CalendarEntry, el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    const width = 232
    // Store page coordinates, not viewport ones, so the card stays glued to the
    // chip while the page scrolls instead of drifting with the viewport.
    setPopup({
      entry,
      x:
        Math.min(
          Math.max(8, rect.left + rect.width / 2 - width / 2),
          document.documentElement.clientWidth - width - 8
        ) + window.scrollX,
      y: rect.bottom + 6 + window.scrollY,
    })
  }

  const openBooking = (iso: string) => {
    setBooking({ start: iso, end: iso })
    setEmployeeId('')
    setNote('')
    setError('')
    setPopup(null)
  }

  const closeBooking = () => {
    setBooking(null)
    setError('')
  }

  const save = () => {
    if (!booking) return
    if (!employeeId) {
      setError('Choose which employee this is for.')
      return
    }
    if (booking.end < booking.start) {
      setError('The end date cannot be before the start date.')
      return
    }
    setError('')
    startSaving(async () => {
      const result = await createHolidayForUser(employeeId, booking.start, booking.end, note)
      if (result.error) {
        setError(result.error)
        return
      }
      closeBooking()
      router.refresh()
    })
  }

  const bookingDays = booking && booking.end >= booking.start
    ? countWorkingDays(booking.start, booking.end)
    : 0

  const step = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1)
    setView({ year: d.getFullYear(), month: d.getMonth() })
  }

  // ISO date -> everyone off that day.
  const byDay: Record<string, CalendarEntry[]> = {}
  for (const entry of entries) {
    for (const iso of eachDate(entry.startISO, entry.endISO)) {
      ;(byDay[iso] ||= []).push(entry)
    }
  }

  const weeks = buildMonthGrid(view.year, view.month)
  const todayISO = toISODate(today)

  const visible = new Map<string, CalendarEntry>()
  for (const week of weeks) {
    for (const date of week) {
      if (!date) continue
      for (const entry of byDay[toISODate(date)] ?? []) {
        if (!visible.has(entry.userId)) visible.set(entry.userId, entry)
      }
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-xs text-gray-500">
          Hover a day and press <span className="font-semibold text-gray-700">+</span> to book holiday.
        </p>
        <button
          type="button"
          onClick={() => openBooking(todayISO)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-[3px] text-sm font-semibold bg-[#1B4332] text-white hover:bg-[#2D6A4F] shadow-sm transition-colors flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add holiday
        </button>
      </div>

      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => step(-1)}
          className="w-9 h-9 rounded-[3px] border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors flex-shrink-0"
          aria-label="Previous month"
        >
          <ChevronLeft className="w-4 h-4 text-gray-600" />
        </button>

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

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d} className="text-center text-[10px] font-bold uppercase tracking-wide text-gray-400 py-1">
            <span className="hidden sm:inline">{d}</span>
            <span className="sm:hidden">{d.slice(0, 1)}</span>
          </div>
        ))}
      </div>

      <div className="space-y-1">
        {weeks.map((week, wi) => (
          <div key={wi} className="grid grid-cols-7 gap-1">
            {week.map((date, di) => {
              if (!date) return <div key={di} className="min-h-[76px] sm:min-h-[100px]" />

              const iso = toISODate(date)
              const people = byDay[iso] ?? []
              const weekend = !isWorkingDay(date)

              return (
                <div
                  key={di}
                  className={`group relative min-h-[76px] sm:min-h-[100px] rounded-[3px] border p-1 transition-colors ${
                    iso === todayISO
                      ? 'border-[#1B4332] bg-[#1B4332]/5'
                      : weekend
                      ? 'border-gray-100 bg-gray-50'
                      : 'border-gray-100 bg-white'
                  } hover:border-[#1B4332]/40`}
                >
                  <p className={`text-[11px] font-semibold mb-1 ${weekend ? 'text-gray-300' : 'text-gray-500'}`}>
                    {date.getDate()}
                  </p>

                  {/* Quick add — appears on hover, always reachable by keyboard */}
                  <button
                    type="button"
                    onClick={() => openBooking(iso)}
                    title={`Book holiday on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}
                    aria-label={`Book holiday on ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}
                    className="absolute top-1 right-1 w-5 h-5 rounded-[3px] bg-[#1B4332] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[#2D6A4F] transition-opacity shadow-sm"
                  >
                    <Plus className="w-3 h-3" />
                  </button>

                  <div className="space-y-1">
                    {people.slice(0, 2).map((p, i) => {
                      const approved = p.status === 'approved'
                      return (
                        <button
                          key={`${p.userId}-${i}`}
                          type="button"
                          onClick={(e) => openPopup(p, e.currentTarget)}
                          title={`${p.name} — ${approved ? 'confirmed' : 'awaiting approval'}`}
                          className="flex w-full items-center justify-center gap-1 rounded-[3px] px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold leading-tight overflow-hidden cursor-pointer hover:brightness-95 transition-[filter]"
                          style={{
                            background: `${p.colour}${approved ? '24' : '14'}`,
                            color: p.colour,
                            opacity: approved ? 1 : 0.8,
                          }}
                        >
                          {approved
                            ? <Plane className="w-2.5 h-2.5 flex-shrink-0" />
                            : <Clock className="w-2.5 h-2.5 flex-shrink-0" />}
                          <span className="truncate">{p.name.split(' ')[0]}</span>
                        </button>
                      )
                    })}
                    {people.length > 2 && (
                      <span className="block text-center text-[9px] font-medium text-gray-400">
                        +{people.length - 2} more
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {/* Booking dialog */}
      {booking && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-gray-900/40" onClick={closeBooking} />

          <div className="relative w-full sm:max-w-md bg-white rounded-t-[3px] sm:rounded-[3px] shadow-xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
              <h4 className="flex items-center gap-2 font-bold text-gray-900">
                <UserPlus className="w-5 h-5 text-[#1B4332] flex-shrink-0" />
                Book Holiday
              </h4>
              <button
                type="button"
                onClick={closeBooking}
                className="text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                  Employee
                </label>
                <select
                  value={employeeId}
                  onChange={(e) => { setEmployeeId(e.target.value); setError('') }}
                  className={FIELD_CLASS + ' cursor-pointer'}
                  autoFocus
                >
                  <option value="">Choose someone…</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                    From
                  </label>
                  <input
                    type="date"
                    value={booking.start}
                    onChange={(e) => setBooking((b) => b && { ...b, start: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                    To
                  </label>
                  <input
                    type="date"
                    value={booking.end}
                    min={booking.start}
                    onChange={(e) => setBooking((b) => b && { ...b, end: e.target.value })}
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-[3px] px-3 py-2.5">
                <Plane className="w-4 h-4 text-[#1B4332] flex-shrink-0" />
                <p className="text-sm text-gray-700">
                  <span className="font-bold text-gray-900">{pluralDays(bookingDays)}</span>
                  {' '}will be deducted
                  <span className="text-gray-400"> · weekends are not counted</span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                  Note <span className="font-normal normal-case tracking-normal text-gray-400">(optional)</span>
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Shutdown week"
                  className={FIELD_CLASS}
                />
              </div>

              {error && (
                <div className="bg-red-50 text-red-700 p-3 rounded-[3px] text-sm border border-red-100">
                  {error}
                </div>
              )}

              <p className="text-xs text-gray-500">
                This is approved straight away and the employee is told you arranged it.
              </p>
            </div>

            <div className="flex items-center gap-2 px-5 py-4 border-t border-gray-100">
              <button
                type="button"
                onClick={save}
                disabled={saving || !employeeId || bookingDays === 0}
                className="flex-1 flex items-center justify-center gap-1.5 bg-[#1B4332] hover:bg-[#2D6A4F] text-white font-semibold text-sm px-4 py-2.5 rounded-[3px] transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plane className="w-4 h-4" />}
                Book holiday
              </button>
              <button
                type="button"
                onClick={closeBooking}
                className="px-4 py-2.5 text-sm font-semibold text-gray-500 hover:text-gray-900"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail popup — portalled to the body and absolutely positioned in page
          coordinates, so it scrolls with the chip it belongs to. */}
      {popup && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPopup(null)} />
          <div
            className="absolute z-50 w-[232px] bg-white border border-gray-200 rounded-[3px] shadow-lg p-3"
            style={{ left: popup.x, top: popup.y }}
          >
            <div className="flex items-start gap-2">
              <span className="w-2 h-8 rounded-[3px] flex-shrink-0" style={{ background: popup.entry.colour }} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 text-sm truncate">{popup.entry.name}</p>
                <p className="text-xs text-gray-500">
                  {formatRange(popup.entry.startISO, popup.entry.endISO)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPopup(null)}
                className="text-gray-300 hover:text-gray-600 flex-shrink-0"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2 mt-2.5">
              <span className="px-2 py-1 rounded-[3px] bg-gray-100 text-gray-700 text-[11px] font-semibold">
                {pluralDays(popup.entry.days)}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[11px] font-semibold border ${
                  popup.entry.status === 'approved'
                    ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {popup.entry.status === 'approved'
                  ? <><Plane className="w-3 h-3" />Confirmed</>
                  : <><Clock className="w-3 h-3" />Pending</>}
              </span>
            </div>

            {popup.entry.reason && (
              <p className="text-xs text-gray-600 italic mt-2.5 pt-2.5 border-t border-gray-100">
                &ldquo;{popup.entry.reason}&rdquo;
              </p>
            )}

            {onEditEmployee && (
              <button
                type="button"
                onClick={() => {
                  const id = popup.entry.userId
                  setPopup(null)
                  onEditEmployee(id)
                }}
                className="btn-secondary btn-sm w-full flex items-center justify-center gap-1.5 mt-3"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit this holiday
              </button>
            )}
          </div>
        </>,
        document.body
      )}

      {/* Legend */}
      <div className="mt-3 pt-3 border-t border-gray-100">
        {visible.size === 0 ? (
          <p className="text-xs text-gray-400">Nobody is booked off this month.</p>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {[...visible.values()].map((p) => (
              <span key={p.userId} className="flex items-center gap-1.5 text-[11px] text-gray-600">
                <span className="w-2.5 h-2.5 rounded-[3px] flex-shrink-0" style={{ background: p.colour }} />
                {p.name}
              </span>
            ))}
          </div>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400 mt-2">
          <span className="flex items-center gap-1">
            <Plane className="w-3 h-3" /> Confirmed
          </span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" /> Awaiting approval
          </span>
        </p>
      </div>
    </div>
  )
}
