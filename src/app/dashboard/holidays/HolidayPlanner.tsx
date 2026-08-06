'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import HolidayCalendar from '@/components/HolidayCalendar'
import TabBar from '@/components/TabBar'
import { HolidayRequest, HolidayStatus } from '@/lib/types'
import {
  countWorkingDays,
  eachDate,
  formatRange,
  pluralDays,
  formatDay,
  shortDay,
  toISODate,
  parseISODate,
} from '@/lib/holidays'
import {
  createHolidayRequest, updateHolidayRequest, deleteHolidayRequest, acknowledgeHoliday,
} from './actions'
import {
  CalendarPlus, Loader2, AlertCircle, MessageSquare, Trash2,
  PencilLine, X, CheckCircle2, Clock, CalendarDays, ArrowRight,
  CalendarCheck, MousePointerClick, Wallet, Plane, History, BellRing,
} from 'lucide-react'

function StatusPill({ status }: { status: HolidayStatus }) {
  const config = {
    pending:  { label: 'Pending',  className: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Clock },
    approved: { label: 'Approved', className: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
    rejected: { label: 'Rejected', className: 'bg-red-50 text-red-700 border-red-200',       Icon: AlertCircle },
  }[status]

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[3px] border flex-shrink-0 ${config.className}`}>
      <config.Icon className="w-3 h-3" />
      {config.label}
    </span>
  )
}

interface Props {
  requests: HolidayRequest[]
  remaining: number
}

export default function HolidayPlanner({ requests, remaining }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<'book' | 'requests' | 'holidays'>('book')
  const [start, setStart] = useState<string | null>(null)
  const [end, setEnd] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  // Mark days already spoken for, so the calendar shows clashes at a glance.
  // The request being edited is excluded — it should not clash with itself.
  const marked: Record<string, 'pending' | 'approved'> = {}
  for (const r of requests) {
    if (r.status === 'rejected' || r.id === editingId) continue
    for (const iso of eachDate(r.start_date, r.end_date)) {
      marked[iso] = r.status as 'pending' | 'approved'
    }
  }

  const effectiveEnd = end ?? start
  const selectedDays = start && effectiveEnd ? countWorkingDays(start, effectiveEnd) : 0
  const overAllowance = selectedDays > remaining

  // "Requests" is anything still in play; confirmed holidays get their own tab.
  const todayISO = toISODate(new Date())
  const openRequests = requests.filter((r) => r.status !== 'approved')
  const approved = requests.filter((r) => r.status === 'approved')
  const upcoming = approved
    .filter((r) => r.end_date >= todayISO)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
  const past = approved.filter((r) => r.end_date < todayISO)
  const approvedDays = approved.reduce((total, r) => total + r.days_count, 0)

  const daysUntil = (iso: string) =>
    Math.round((parseISODate(iso).getTime() - parseISODate(todayISO).getTime()) / 86_400_000)

  const countdown = (startISO: string) => {
    const days = daysUntil(startISO)
    if (days < 0) return 'On holiday now'
    if (days === 0) return 'Starts today'
    if (days === 1) return 'Tomorrow'
    return `In ${days} days`
  }

  const reset = () => {
    setStart(null)
    setEnd(null)
    setReason('')
    setEditingId(null)
    setError('')
  }

  const submit = () => {
    if (!start) {
      setError('Please choose your dates on the calendar.')
      return
    }
    setError('')
    startTransition(async () => {
      const result = editingId
        ? await updateHolidayRequest(editingId, start, effectiveEnd!, reason)
        : await createHolidayRequest(start, effectiveEnd!, reason)

      if (result.error) {
        setError(result.error)
        return
      }
      reset()
      router.refresh()
      // Show the result of what they just did.
      setTab('requests')
    })
  }

  const beginEdit = (request: HolidayRequest) => {
    setEditingId(request.id)
    setStart(request.start_date)
    setEnd(request.end_date)
    setReason(request.reason ?? '')
    setError('')
    setTab('book')
  }

  const dismissNotice = (id: string) => {
    startTransition(async () => {
      const result = await acknowledgeHoliday(id)
      if (result.error) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  const withdraw = (id: string) => {
    setError('')
    startTransition(async () => {
      const result = await deleteHolidayRequest(id)
      if (result.error) {
        setError(result.error)
        return
      }
      if (editingId === id) reset()
      router.refresh()
    })
  }

  return (
    <div>
      {/* Tabs */}
      <TabBar
        active={tab}
        onChange={(value) => setTab(value as typeof tab)}
        className="mb-5"
        tabs={[
          { value: 'book',     label: editingId ? 'Edit Request' : 'Book Time Off', icon: CalendarPlus },
          { value: 'requests', label: 'My Requests',  icon: CalendarDays, count: openRequests.length },
          { value: 'holidays', label: 'My Holidays',  icon: Plane,        count: approved.length },
        ]}
      />

      {/* ── Book ── */}
      {tab === 'book' && (
        <div className="card">
          {/* Columns stretch to equal height so the divider runs the full card,
              and the negative margin carries it into the card's own padding. */}
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
            {/* Calendar */}
            <div>
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <h3 className="font-bold text-gray-900">
                    {editingId ? 'Edit your request' : 'Choose your dates'}
                  </h3>
                  <p className="text-gray-500 text-sm mt-0.5">
                    Tap your first day, then your last day. For a single day, tap it once.
                  </p>
                </div>
                {editingId && (
                  <button
                    type="button"
                    onClick={reset}
                    className="text-xs font-semibold text-gray-500 hover:text-gray-800 inline-flex items-center gap-1 flex-shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel edit
                  </button>
                )}
              </div>

              <div className="w-full max-w-[420px] mx-auto lg:max-w-none lg:mx-0">
                <HolidayCalendar
                  start={start}
                  end={end}
                  onSelect={(s, e) => { setStart(s); setEnd(e); setError('') }}
                  marked={marked}
                />
              </div>
            </div>

            {/* Details — a full-height rule separates the two halves on desktop */}
            <div className="flex flex-col justify-center space-y-5 lg:border-l lg:border-gray-200 lg:pl-8 lg:-my-5 lg:py-5">
              {/* Request summary */}
              <div className="border border-gray-200 rounded-[3px] overflow-hidden">
                <div className="bg-gray-50 border-b border-gray-200 px-4 py-2">
                  <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    Your request
                  </p>
                </div>

                {start ? (
                  <div className="p-4">
                    <p className="text-lg font-bold text-gray-900 leading-snug">
                      {formatRange(start, effectiveEnd!)}
                    </p>

                    {/* From → To, with the deducted days called out */}
                    <div className="flex items-stretch gap-1.5 sm:gap-2 mt-3">
                      <div className="flex-1 min-w-0 border border-gray-200 rounded-[3px] px-2.5 py-2.5 bg-white">
                        <p className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          <CalendarDays className="w-3 h-3 flex-shrink-0" />
                          From
                        </p>
                        <p className="text-sm font-semibold text-gray-900 mt-1 truncate">{shortDay(start)}</p>
                      </div>

                      <div className="flex items-center justify-center flex-shrink-0">
                        <ArrowRight className="w-4 h-4 text-gray-300" />
                      </div>

                      <div className="flex-1 min-w-0 border border-gray-200 rounded-[3px] px-2.5 py-2.5 bg-white">
                        <p className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          <CalendarCheck className="w-3 h-3 flex-shrink-0" />
                          To
                        </p>
                        <p className="text-sm font-semibold text-gray-900 mt-1 truncate">{shortDay(effectiveEnd!)}</p>
                      </div>

                      <div className="flex-shrink-0 w-[68px] bg-[#1B4332] rounded-[3px] px-2 py-2.5 flex flex-col items-center justify-center">
                        <p className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Days</p>
                        <p className="text-lg font-bold text-white leading-none mt-1">{selectedDays}</p>
                      </div>
                    </div>

                    <p className="flex items-start gap-1.5 text-xs text-gray-500 mt-3">
                      {!end ? (
                        <>
                          <MousePointerClick className="w-3.5 h-3.5 flex-shrink-0 mt-px text-gray-400" />
                          Tap a second day for a longer break, or submit for a single day.
                        </>
                      ) : (
                        <>
                          <Wallet className="w-3.5 h-3.5 flex-shrink-0 mt-px text-gray-400" />
                          Leaves you {pluralDays(Math.max(0, remaining - selectedDays))} for the year.
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="px-4 py-10 text-center">
                    <div className="w-11 h-11 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-3">
                      <CalendarDays className="w-5 h-5 text-gray-400" />
                    </div>
                    <p className="text-sm font-semibold text-gray-700">No dates chosen yet</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Tap a day on the calendar to get started.
                    </p>
                  </div>
                )}
              </div>

              {overAllowance && (
                <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-[3px] p-3">
                  <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-800">
                    This is more than your {pluralDays(remaining)} remaining. You can still submit,
                    but your manager will see it goes over your allowance.
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="reason" className="block text-sm font-semibold text-gray-700 mb-1.5">
                  Reason
                  <span className="font-normal text-gray-400 ml-1">(optional)</span>
                </label>
                <textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="input min-h-[90px] resize-y"
                  placeholder="e.g. Family holiday"
                />
              </div>

              {error && (
                <div className="bg-red-50 text-red-700 p-3 rounded-[3px] text-sm border border-red-100">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={submit}
                disabled={pending || !start}
                className="btn-primary w-full flex items-center justify-center py-3.5
                  disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none disabled:cursor-not-allowed"
              >
                {pending
                  ? <><Loader2 className="w-5 h-5 animate-spin mr-2" />Sending…</>
                  : editingId ? 'Resubmit Request' : 'Request Time Off'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Requests ── */}
      {tab === 'requests' && (
        <div className="card">
          {openRequests.length === 0 ? (
            <div className="text-center py-14">
              <div className="w-14 h-14 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
                <CalendarDays className="w-7 h-7 text-gray-400" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-1">Nothing awaiting a decision</h3>
              <p className="text-gray-500 text-sm mb-5">
                {approved.length > 0
                  ? 'Your confirmed holidays are under My Holidays.'
                  : 'Book your first days off and they will show up here.'}
              </p>
              <button type="button" onClick={() => setTab('book')} className="btn-primary btn-sm">
                Book time off
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="bg-red-50 text-red-700 p-3 rounded-[3px] text-sm border border-red-100 mb-4">
                  {error}
                </div>
              )}
              <div className="space-y-3">
                {openRequests.map((r) => (
                  <div key={r.id} className="border border-gray-100 rounded-[3px] p-4 bg-gray-50">
                    {/* Dates on the left, status and actions on the right */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 text-sm">
                          {formatRange(r.start_date, r.end_date)}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {pluralDays(r.days_count)} · requested {formatDay(r.created_at.slice(0, 10))}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <StatusPill status={r.status} />
                        {r.status !== 'approved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => beginEdit(r)}
                              disabled={pending}
                              className="btn-secondary btn-sm flex items-center gap-1.5 disabled:opacity-50"
                            >
                              <PencilLine className="w-3.5 h-3.5" />
                              {r.status === 'rejected' ? 'Edit & resubmit' : 'Change dates'}
                            </button>
                            <button
                              type="button"
                              onClick={() => withdraw(r.id)}
                              disabled={pending}
                              className="text-xs font-semibold text-gray-500 hover:text-red-600 inline-flex items-center gap-1.5 px-2 py-2 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Withdraw
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {r.reason && (
                      <p className="text-sm text-gray-600 mt-3 pt-3 border-t border-gray-200">
                        {r.reason}
                      </p>
                    )}

                    {r.status === 'rejected' && r.admin_note && (
                      <div className="flex items-start gap-2.5 bg-red-50 border border-red-100 rounded-[3px] p-3 mt-3">
                        <MessageSquare className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-red-800 uppercase tracking-wide">
                            Manager&apos;s note
                          </p>
                          <p className="text-sm text-red-700 mt-0.5">{r.admin_note}</p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Confirmed holidays ── */}
      {tab === 'holidays' && (
        <div className="card">
          {approved.length === 0 ? (
            <div className="text-center py-14">
              <div className="w-14 h-14 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
                <Plane className="w-7 h-7 text-gray-400" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-1">No confirmed holidays yet</h3>
              <p className="text-gray-500 text-sm mb-5">
                Once your manager approves a request it will appear here.
              </p>
              <button type="button" onClick={() => setTab('book')} className="btn-primary btn-sm">
                Book time off
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Headline */}
              <div className="flex items-center gap-3 bg-[#1B4332]/5 border border-[#1B4332]/20 rounded-[3px] p-4">
                <div className="w-10 h-10 bg-[#1B4332] rounded-[3px] flex items-center justify-center flex-shrink-0">
                  <Plane className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-gray-900">
                    {pluralDays(approvedDays)} confirmed
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Across {approved.length} booking{approved.length === 1 ? '' : 's'} · {pluralDays(remaining)} still remaining
                  </p>
                </div>
              </div>

              {upcoming.length > 0 && (
                <section>
                  <h4 className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    <CalendarCheck className="w-3.5 h-3.5" />
                    Coming up
                  </h4>
                  <div className="space-y-3">
                    {upcoming.map((r) => {
                      const isNew = r.created_by_admin && !r.acknowledged_at
                      return (
                        <div
                          key={r.id}
                          className={`border rounded-[3px] p-4 ${
                            isNew
                              ? 'border-[#1B4332]/40 bg-[#1B4332]/5 ring-1 ring-[#1B4332]/20'
                              : 'border-gray-100 bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-100 rounded-[3px] flex items-center justify-center flex-shrink-0">
                              <CheckCircle2 className="w-5 h-5 text-green-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-semibold text-gray-900 text-sm">
                                {formatRange(r.start_date, r.end_date)}
                              </p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {pluralDays(r.days_count)}{r.reason ? ` · ${r.reason}` : ''}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 text-xs font-semibold rounded-[3px] border bg-[#1B4332]/5 text-[#1B4332] border-[#1B4332]/20 flex-shrink-0">
                              {countdown(r.start_date)}
                            </span>
                          </div>

                          {isNew && (
                            <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-[#1B4332]/15">
                              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                                <BellRing className="w-3.5 h-3.5 flex-shrink-0" />
                                Your manager booked this for you
                              </p>
                              <button
                                type="button"
                                onClick={() => dismissNotice(r.id)}
                                disabled={pending}
                                className="btn-secondary btn-sm disabled:opacity-50"
                              >
                                Got it
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {past.length > 0 && (
                <section>
                  <h4 className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    <History className="w-3.5 h-3.5" />
                    Already taken
                  </h4>
                  <div className="space-y-3">
                    {past.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 border border-gray-100 rounded-[3px] p-4">
                        <div className="w-10 h-10 bg-gray-100 rounded-[3px] flex items-center justify-center flex-shrink-0">
                          <CheckCircle2 className="w-5 h-5 text-gray-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-700 text-sm">
                            {formatRange(r.start_date, r.end_date)}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {pluralDays(r.days_count)}{r.reason ? ` · ${r.reason}` : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
