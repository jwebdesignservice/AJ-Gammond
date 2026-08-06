'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { HolidayRequestWithUser, HolidayStatus } from '@/lib/types'
import { colourForUser, formatRange, pluralDays, formatDay, shortDay } from '@/lib/holidays'
import { reviewHolidayRequest } from './actions'
import {
  Check, X, Loader2, AlertCircle, MessageSquare, Inbox,
  CalendarDays, CalendarCheck, ArrowRight, Wallet, Clock, ChevronDown,
} from 'lucide-react'

interface Props {
  requests: HolidayRequestWithUser[]
  /** user_id -> working days still available this year. */
  remainingByUser: Record<string, number>
  /** Decided requests start collapsed and can be reopened to change. */
  decided?: boolean
}

function ReviewCard({
  request,
  remaining,
  decided,
}: {
  request: HolidayRequestWithUser
  remaining: number
  decided: boolean
}) {
  const router = useRouter()
  // Pending requests need action, so they open by default. Decided ones stay
  // compact until the admin chooses to revisit them.
  const [expanded, setExpanded] = useState(!decided)
  const [note, setNote] = useState(request.admin_note ?? '')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const name = request.profiles?.name || request.profiles?.email || 'Unknown employee'
  const colour = colourForUser(request.user_id)
  const initials = name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  const exceeds = request.status !== 'approved' && request.days_count > remaining

  const decide = (status: Extract<HolidayStatus, 'approved' | 'rejected'>) => {
    setError('')
    startTransition(async () => {
      const result = await reviewHolidayRequest(request.id, status, note)
      if (result.error) {
        setError(result.error)
        return
      }
      // Pull the saved values back from the server so the card reflects the
      // database, not just what was typed.
      router.refresh()
      if (decided) setExpanded(false)
    })
  }

  return (
    <div className="border border-gray-200 rounded-[3px] bg-white overflow-hidden">
      {/* Compact summary row */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 transition-colors"
      >
        <div
          className="w-9 h-9 rounded-[3px] flex items-center justify-center flex-shrink-0"
          style={{ background: colour }}
        >
          <span className="text-[11px] font-bold text-white">{initials}</span>
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 text-sm truncate">{name}</p>
          <p className="text-xs text-gray-500 truncate">
            {formatRange(request.start_date, request.end_date)} · {pluralDays(request.days_count)}
          </p>
        </div>

        {exceeds && (
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[3px] bg-amber-50 text-amber-700 border border-amber-200 flex-shrink-0">
            <AlertCircle className="w-3 h-3" />
            Over allowance
          </span>
        )}

        {decided && (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[3px] border flex-shrink-0 ${
              request.status === 'approved'
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {request.status === 'approved' ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
            {request.status === 'approved' ? 'Approved' : 'Rejected'}
          </span>
        )}

        <ChevronDown
          className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Details + decision */}
      {expanded && (
        <div className="border-t border-gray-100 grid lg:grid-cols-2">
          <div className="p-4">
            <div className="flex items-stretch gap-1.5 sm:gap-2">
              <div className="flex-1 min-w-0 border border-gray-200 rounded-[3px] px-2.5 py-2">
                <p className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  <CalendarDays className="w-3 h-3 flex-shrink-0" />
                  From
                </p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5 truncate">
                  {shortDay(request.start_date)}
                </p>
              </div>

              <div className="flex items-center justify-center flex-shrink-0">
                <ArrowRight className="w-4 h-4 text-gray-300" />
              </div>

              <div className="flex-1 min-w-0 border border-gray-200 rounded-[3px] px-2.5 py-2">
                <p className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  <CalendarCheck className="w-3 h-3 flex-shrink-0" />
                  To
                </p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5 truncate">
                  {shortDay(request.end_date)}
                </p>
              </div>

              <div className="flex-shrink-0 w-[60px] bg-[#1B4332] rounded-[3px] px-2 py-2 flex flex-col items-center justify-center">
                <p className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Days</p>
                <p className="text-base font-bold text-white leading-none mt-0.5">{request.days_count}</p>
              </div>
            </div>

            {request.reason && (
              <div className="flex items-start gap-2 mt-3">
                <MessageSquare className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-gray-600 italic">&ldquo;{request.reason}&rdquo;</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-gray-500">
              <span className="flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-gray-400" />
                {pluralDays(remaining)} remaining
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                Asked {formatDay(request.created_at.slice(0, 10))}
              </span>
            </div>

            {exceeds && (
              <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-[3px] p-2.5 mt-3 sm:hidden">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800">
                  Over allowance: {pluralDays(request.days_count)} requested, only{' '}
                  {pluralDays(remaining)} left.
                </p>
              </div>
            )}
          </div>

          <div className="p-4 bg-gray-50 border-t lg:border-t-0 lg:border-l border-gray-200 flex flex-col justify-center">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              Note for {name.split(' ')[0]}
            </label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[68px] resize-y rounded-[3px] border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332] focus:border-transparent"
              placeholder="Required when rejecting, optional when approving"
            />

            {error && (
              <div className="bg-red-50 text-red-700 p-2.5 rounded-[3px] text-xs border border-red-100 mt-2">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 mt-3">
              <button
                type="button"
                onClick={() => decide('approved')}
                disabled={pending || request.status === 'approved'}
                className="flex items-center justify-center gap-1.5 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm px-4 py-2.5 rounded-[3px] transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {request.status === 'approved' ? 'Approved' : 'Approve'}
              </button>
              <button
                type="button"
                onClick={() => decide('rejected')}
                disabled={pending || request.status === 'rejected'}
                className="flex items-center justify-center gap-1.5 bg-white border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-sm px-4 py-2.5 rounded-[3px] transition-colors disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200 disabled:cursor-not-allowed"
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                {request.status === 'rejected' ? 'Rejected' : 'Reject'}
              </button>
            </div>

            {decided && (
              <p className="text-[11px] text-gray-400 mt-2">
                Changing this updates the employee&apos;s balance straight away.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AdminHolidayReview({ requests, remainingByUser, decided = false }: Props) {
  if (requests.length === 0) {
    return (
      <div className="text-center py-14">
        <div className="w-14 h-14 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
          <Inbox className="w-7 h-7 text-gray-400" />
        </div>
        <h3 className="font-semibold text-gray-900 mb-1">
          {decided ? 'No decisions yet' : 'Nothing to review'}
        </h3>
        <p className="text-gray-500 text-sm">
          {decided
            ? 'Approved and rejected requests will be listed here.'
            : 'New holiday requests will appear here for approval.'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {requests.map((request) => (
        <ReviewCard
          key={`${request.id}-${request.status}-${request.admin_note ?? ''}`}
          request={request}
          remaining={remainingByUser[request.user_id] ?? 0}
          decided={decided}
        />
      ))}
    </div>
  )
}
