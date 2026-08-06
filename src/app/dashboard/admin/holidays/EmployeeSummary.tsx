'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { HolidayStatus } from '@/lib/types'
import { colourForUser, pluralDays, formatRange, countWorkingDays } from '@/lib/holidays'
import { updateAllowance, updateHolidayDates, cancelHoliday } from './actions'
import {
  Check, Loader2, Users, Pencil, X, ChevronDown, Plane, Clock, Trash2, CalendarDays,
} from 'lucide-react'

export interface EmployeeHoliday {
  id: string
  start_date: string
  end_date: string
  days_count: number
  status: HolidayStatus
  reason: string | null
  created_by_admin?: boolean
}

export interface EmployeeRow {
  id: string
  name: string
  email: string
  allowance: number
  taken: number
  pending: number
  remaining: number
  holidays: EmployeeHoliday[]
}

const FIELD =
  'h-9 w-full rounded-[3px] border border-gray-200 bg-white px-2 text-sm text-gray-900 ' +
  'focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent'

/** One booked holiday, with inline date editing and a cancel option. */
function HolidayLine({ holiday, name }: { holiday: EmployeeHoliday; name: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<'view' | 'edit' | 'cancel'>('view')
  const [start, setStart] = useState(holiday.start_date)
  const [end, setEnd] = useState(holiday.end_date)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const approved = holiday.status === 'approved'
  const newDays = end >= start ? countWorkingDays(start, end) : 0

  const reset = () => {
    setMode('view')
    setStart(holiday.start_date)
    setEnd(holiday.end_date)
    setNote('')
    setError('')
  }

  const saveDates = () => {
    setError('')
    startTransition(async () => {
      const result = await updateHolidayDates(holiday.id, start, end)
      if (result.error) return setError(result.error)
      setMode('view')
      router.refresh()
    })
  }

  const doCancel = () => {
    setError('')
    startTransition(async () => {
      const result = await cancelHoliday(holiday.id, note)
      if (result.error) return setError(result.error)
      router.refresh()
    })
  }

  return (
    <div className="border border-gray-100 rounded-[3px] bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[11px] font-semibold border flex-shrink-0 ${
              approved
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {approved ? <Plane className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            {approved ? 'Booked' : 'Pending'}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate">
              {formatRange(holiday.start_date, holiday.end_date)}
            </p>
            <p className="text-xs text-gray-500">
              {pluralDays(holiday.days_count)}
              {holiday.created_by_admin ? ' · booked by manager' : ''}
              {holiday.reason ? ` · ${holiday.reason}` : ''}
            </p>
          </div>
        </div>

        {mode === 'view' && (
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className="btn-secondary btn-sm flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit dates
            </button>
            <button
              type="button"
              onClick={() => setMode('cancel')}
              className="text-xs font-semibold text-gray-500 hover:text-red-600 inline-flex items-center gap-1.5 px-2 py-2"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        )}
      </div>

      {mode === 'edit' && (
        <div className="mt-3 pt-3 border-t border-gray-100 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">From</label>
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={FIELD} />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">To</label>
              <input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={FIELD} />
            </div>
          </div>

          <p className="text-xs text-gray-500">
            New length: <span className="font-bold text-gray-900">{pluralDays(newDays)}</span>
            {newDays !== holiday.days_count && (
              <span className="text-gray-400"> (was {pluralDays(holiday.days_count)})</span>
            )}
          </p>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveDates}
              disabled={pending || newDays === 0}
              className="btn-primary btn-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Save dates
            </button>
            <button type="button" onClick={reset} className="text-xs font-semibold text-gray-500 hover:text-gray-800 px-2">
              Cancel
            </button>
          </div>
        </div>
      )}

      {mode === 'cancel' && (
        <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
            Why is this being cancelled?
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={`${name.split(' ')[0]} will see this`}
            className={FIELD}
            autoFocus
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <p className="text-[11px] text-gray-500">
            The {pluralDays(holiday.days_count)} go back into their allowance and it is kept in the history.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={doCancel}
              disabled={pending || !note.trim()}
              className="btn-danger btn-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
              Cancel holiday
            </button>
            <button type="button" onClick={reset} className="text-xs font-semibold text-gray-500 hover:text-gray-800 px-2">
              Keep it
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ employee, defaultOpen = false }: { employee: EmployeeRow; defaultOpen?: boolean }) {
  const router = useRouter()
  const ref = useRef<HTMLDivElement | null>(null)
  const [value, setValue] = useState(String(employee.allowance))
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(defaultOpen)
  const [selectedHoliday, setSelectedHoliday] = useState(employee.holidays[0]?.id ?? '')

  // Arriving from the calendar's Edit button: bring the row into view.
  useEffect(() => {
    if (defaultOpen) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [defaultOpen])
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const colour = colourForUser(employee.id)
  const changed = value !== String(employee.allowance)
  const usedPercent = employee.allowance > 0
    ? Math.min(100, Math.round((employee.taken / employee.allowance) * 100))
    : 0

  const save = () => {
    setError('')
    setSaved(false)
    startTransition(async () => {
      const result = await updateAllowance(employee.id, Number(value))
      if (result.error) return setError(result.error)
      setSaved(true)
      setEditing(false)
      router.refresh()
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <div
      ref={ref}
      className={`border rounded-[3px] bg-gray-50 overflow-hidden transition-colors ${
        defaultOpen ? 'border-[#1B4332]/40 ring-1 ring-[#1B4332]/20' : 'border-gray-100'
      }`}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex items-center gap-2.5 min-w-0 text-left flex-1 group"
          >
            <span className="w-2.5 h-8 rounded-[3px] flex-shrink-0" style={{ background: colour }} />
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-sm truncate group-hover:text-[#1B4332] transition-colors">
                {employee.name}
              </p>
              <p className="text-xs text-gray-500 truncate">{employee.email}</p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>

          {editing ? (
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="hidden sm:block text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                Allowance
              </span>
              <input
                type="number"
                min={0}
                max={365}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoFocus
                className="w-16 h-9 text-center rounded-[3px] border border-gray-200 bg-white px-2 text-sm font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent"
                aria-label={`Holiday allowance for ${employee.name}`}
              />
              <button
                type="button"
                onClick={save}
                disabled={pending || !changed}
                className="btn-secondary btn-sm disabled:opacity-40 px-2.5"
              >
                {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : saved ? <Check className="w-3.5 h-3.5 text-green-600" /> : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => { setValue(String(employee.allowance)); setEditing(false); setError('') }}
                className="text-gray-400 hover:text-gray-700"
                aria-label="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-shrink-0">
              <div className="text-right">
                <p className="text-xl font-bold leading-none text-[#1B4332]">{employee.remaining}</p>
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mt-1">Days left</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="w-8 h-8 rounded-[3px] border border-gray-200 flex items-center justify-center text-gray-400 hover:text-[#1B4332] hover:border-[#1B4332] transition-colors"
                title={`Change allowance (currently ${employee.allowance})`}
                aria-label={`Change holiday allowance for ${employee.name}`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

        <div className="h-1.5 bg-gray-200 rounded-[3px] overflow-hidden mb-2">
          <div className="h-full rounded-[3px]" style={{ width: `${usedPercent}%`, background: colour }} />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="text-gray-500">Taken <span className="font-bold text-gray-900">{employee.taken}</span></span>
          <span className="text-gray-500">Pending <span className="font-bold text-amber-600">{employee.pending}</span></span>
          <span className="text-gray-400">of {pluralDays(employee.allowance)} allowance</span>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="ml-auto text-[#1B4332] font-semibold hover:underline"
          >
            {employee.holidays.length === 0
              ? 'No holidays booked'
              : `${open ? 'Hide' : 'View'} ${employee.holidays.length} holiday${employee.holidays.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-gray-200 bg-white p-4">
          <h5 className="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">
            <CalendarDays className="w-3.5 h-3.5" />
            Booked holidays
          </h5>

          {employee.holidays.length === 0 ? (
            <p className="text-sm text-gray-500">
              {employee.name.split(' ')[0]} has no holidays booked. Use the Team Calendar to add one.
            </p>
          ) : (
            // One at a time, chosen from a dropdown, so the panel stays the same
            // height no matter how many holidays somebody has.
            <div className="space-y-3">
              {employee.holidays.length > 1 && (
                <select
                  value={selectedHoliday}
                  onChange={(e) => setSelectedHoliday(e.target.value)}
                  className="w-full h-10 rounded-[3px] border border-gray-200 bg-white px-3 text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent cursor-pointer"
                  aria-label={`Choose a holiday for ${employee.name}`}
                >
                  {employee.holidays.map((h) => (
                    <option key={h.id} value={h.id}>
                      {formatRange(h.start_date, h.end_date)} · {pluralDays(h.days_count)} ·{' '}
                      {h.status === 'approved' ? 'Booked' : 'Pending'}
                    </option>
                  ))}
                </select>
              )}

              {(() => {
                const chosen =
                  employee.holidays.find((h) => h.id === selectedHoliday) ?? employee.holidays[0]
                return (
                  <HolidayLine
                    key={`${chosen.id}-${chosen.start_date}-${chosen.end_date}`}
                    holiday={chosen}
                    name={employee.name}
                  />
                )
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function EmployeeSummary({
  employees,
  focusId,
}: {
  employees: EmployeeRow[]
  /** Employee to open and scroll to, set when arriving from the calendar. */
  focusId?: string | null
}) {
  if (employees.length === 0) {
    return (
      <div className="text-center py-10">
        <div className="w-12 h-12 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-3">
          <Users className="w-6 h-6 text-gray-400" />
        </div>
        <p className="text-gray-500 text-sm">No employees found.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {employees.map((employee) => (
        // Key includes the figures so a row remounts with fresh values after a
        // save, approval or date change — otherwise inputs keep stale state.
        <Row
          key={`${employee.id}-${employee.allowance}-${employee.taken}-${employee.pending}-${employee.holidays.length}-${employee.id === focusId}`}
          employee={employee}
          defaultOpen={employee.id === focusId}
        />
      ))}
    </div>
  )
}
