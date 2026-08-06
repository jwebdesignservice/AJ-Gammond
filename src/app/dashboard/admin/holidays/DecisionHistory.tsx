'use client'

import { useState } from 'react'
import { HolidayDecision } from '@/lib/types'
import { colourForUser, formatRange, pluralDays } from '@/lib/holidays'
import {
  Check, X, MessageSquare, History, ChevronLeft, ChevronRight, RotateCcw,
} from 'lucide-react'

const PER_PAGE = 10

/**
 * Read-only audit trail. Entries are never edited or removed here — a
 * resubmitted request keeps its original rejection on record, flagged as
 * superseded so it is clear it is no longer the current state.
 */
export default function DecisionHistory({ decisions }: { decisions: HolidayDecision[] }) {
  const [page, setPage] = useState(0)

  if (decisions.length === 0) {
    return (
      <div className="text-center py-14">
        <div className="w-14 h-14 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
          <History className="w-7 h-7 text-gray-400" />
        </div>
        <h3 className="font-semibold text-gray-900 mb-1">No decisions yet</h3>
        <p className="text-gray-500 text-sm">
          Every approval and rejection is kept here permanently, including ones the
          employee later resubmitted.
        </p>
      </div>
    )
  }

  const pageCount = Math.ceil(decisions.length / PER_PAGE)
  const current = Math.min(page, pageCount - 1)
  const visible = decisions.slice(current * PER_PAGE, current * PER_PAGE + PER_PAGE)

  return (
    <div>
      <div className="space-y-2.5">
        {visible.map((d) => {
          const colour = colourForUser(d.user_id)
          const initials = d.employeeName.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
          const approved = d.decision === 'approved'

          return (
            <div
              key={d.id}
              className={`border rounded-[3px] p-3 ${
                d.superseded ? 'border-gray-100 bg-gray-50/60' : 'border-gray-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-[3px] flex items-center justify-center flex-shrink-0 ${
                    d.superseded ? 'opacity-50' : ''
                  }`}
                  style={{ background: colour }}
                >
                  <span className="text-[11px] font-bold text-white">{initials}</span>
                </div>

                <div className="flex-1 min-w-0">
                  <p className={`font-semibold text-sm truncate ${d.superseded ? 'text-gray-500' : 'text-gray-900'}`}>
                    {d.employeeName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">
                    {formatRange(d.start_date, d.end_date)} · {pluralDays(d.days_count)}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {d.superseded && (
                    <span
                      title="The employee changed or resubmitted this request afterwards"
                      className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-[3px] bg-gray-100 text-gray-500 border border-gray-200"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Superseded
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[3px] border ${
                      approved
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                    } ${d.superseded ? 'opacity-70' : ''}`}
                  >
                    {approved ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                    {approved ? 'Approved' : 'Rejected'}
                  </span>
                </div>
              </div>

              {d.note && (
                <div className="flex items-start gap-2 mt-2.5 pl-12">
                  <MessageSquare className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-gray-600 italic">&ldquo;{d.note}&rdquo;</p>
                </div>
              )}

              <p className="text-[11px] text-gray-400 mt-2 pl-12">
                {new Date(d.created_at).toLocaleString('en-GB', {
                  day: 'numeric', month: 'short', year: 'numeric',
                  hour: '2-digit', minute: '2-digit',
                })}
                {d.adminName ? ` · by ${d.adminName}` : ''}
                {d.superseded ? ' · resubmitted or changed since' : ''}
              </p>
            </div>
          )
        })}
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-gray-100">
          <p className="text-xs text-gray-500">
            {current * PER_PAGE + 1}–{current * PER_PAGE + visible.length} of {decisions.length}
          </p>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
              className="w-8 h-8 rounded-[3px] border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>

            <span className="px-3 text-xs font-semibold text-gray-600">
              Page {current + 1} of {pageCount}
            </span>

            <button
              type="button"
              onClick={() => setPage(current + 1)}
              disabled={current >= pageCount - 1}
              className="w-8 h-8 rounded-[3px] border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
