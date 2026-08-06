'use client'

import { useState } from 'react'
import TabBar from '@/components/TabBar'
import AdminHolidayReview from './AdminHolidayReview'
import TeamCalendar, { CalendarEntry } from './TeamCalendar'
import EmployeeSummary, { EmployeeRow } from './EmployeeSummary'
import DecisionHistory from './DecisionHistory'
import { HolidayDecision, HolidayRequestWithUser } from '@/lib/types'
import { Inbox, CalendarDays, Users, History } from 'lucide-react'

interface Props {
  pendingRequests: HolidayRequestWithUser[]
  decidedRequests: HolidayRequestWithUser[]
  decisions: HolidayDecision[]
  remainingByUser: Record<string, number>
  entries: CalendarEntry[]
  employees: EmployeeRow[]
  year: number
}

export default function HolidayTabs({
  pendingRequests,
  decidedRequests,
  decisions,
  remainingByUser,
  entries,
  employees,
  year,
}: Props) {
  const [tab, setTab] = useState('calendar')
  // Set when the admin presses "Edit this holiday" on the calendar, so the
  // Employees tab opens that person's row straight away.
  const [focusEmployee, setFocusEmployee] = useState<string | null>(null)

  const editEmployee = (userId: string) => {
    setFocusEmployee(userId)
    setTab('employees')
  }

  return (
    <div>
      <TabBar
        active={tab}
        onChange={(value) => { setTab(value); if (value !== 'employees') setFocusEmployee(null) }}
        className="mb-5"
        tabs={[
          { value: 'calendar',  label: 'Team Calendar',      icon: CalendarDays },
          { value: 'requests',  label: 'Requests to Review', icon: Inbox,        count: pendingRequests.length },
          { value: 'employees', label: 'Employees',          icon: Users,        count: employees.length },
          { value: 'history',   label: 'History',            icon: History,      count: decisions.length },
        ]}
      />

      {tab === 'requests' && (
        <div className="card">
          <AdminHolidayReview requests={pendingRequests} remainingByUser={remainingByUser} />
        </div>
      )}

      {tab === 'calendar' && (
        <div className="card">
          <TeamCalendar
            entries={entries}
            employees={employees.map((e) => ({ id: e.id, name: e.name }))}
            onEditEmployee={editEmployee}
          />
        </div>
      )}

      {tab === 'employees' && (
        <div className="card">
          <p className="text-gray-500 text-xs mb-4">
            Change an allowance and press Save. Balances are for {year}.
          </p>
          <EmployeeSummary employees={employees} focusId={focusEmployee} />
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-5">
          {decidedRequests.length > 0 && (
            <div className="card">
              <h4 className="font-bold text-gray-900 text-sm">Current decisions</h4>
              <p className="text-gray-500 text-xs mt-0.5 mb-4">
                Where each request stands right now. Open one to change your decision.
              </p>
              <AdminHolidayReview requests={decidedRequests} remainingByUser={remainingByUser} decided />
            </div>
          )}

          <div className="card">
            <h4 className="font-bold text-gray-900 text-sm">Decision history</h4>
            <p className="text-gray-500 text-xs mt-0.5 mb-4">
              A permanent record of every approval and rejection. Nothing is ever removed,
              including requests an employee later resubmitted.
            </p>
            <DecisionHistory decisions={decisions} />
          </div>
        </div>
      )}
    </div>
  )
}
