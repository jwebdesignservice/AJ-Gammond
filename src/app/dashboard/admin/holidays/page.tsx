export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { CalendarRange, Clock, Plane, CalendarCheck } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { HolidayDecision, HolidayRequestWithUser, UserProfile } from '@/lib/types'
import { colourForUser, toISODate } from '@/lib/holidays'
import { CalendarEntry } from './TeamCalendar'
import { EmployeeRow } from './EmployeeSummary'
import HolidayTabs from './HolidayTabs'
import StatCard from '@/components/StatCard'

const DEFAULT_ALLOWANCE = 28

export default async function AdminHolidaysPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: me } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user?.id)
    .single()

  if (me?.role !== 'admin') redirect('/dashboard')

  const [{ data: profileRows }, { data: requestRows }, { data: decisionRows }] = await Promise.all([
    // '*' rather than a column list so this still works before the
    // hide_from_holiday_planner column exists.
    supabase.from('profiles').select('*').order('name'),
    supabase
      .from('holiday_requests')
      .select('*, profiles:user_id (name, email)')
      .order('start_date', { ascending: false }),
    supabase
      .from('holiday_decisions')
      .select('*, employee:user_id (name, email), admin:admin_id (name, email)')
      .order('created_at', { ascending: false })
      .limit(200),
  ])

  // Test / non-staff accounts are left out of every part of the planner:
  // the employee list, calendar, requests, history and the totals.
  const allProfiles = (profileRows ?? []) as UserProfile[]
  const hiddenIds = new Set(allProfiles.filter((p) => p.hide_from_holiday_planner).map((p) => p.id))
  const profiles = allProfiles.filter((p) => !hiddenIds.has(p.id))
  const requests = ((requestRows ?? []) as unknown as HolidayRequestWithUser[]).filter(
    (r) => !hiddenIds.has(r.user_id)
  )

  const year = new Date().getFullYear()
  const inThisYear = (r: HolidayRequestWithUser) => r.start_date.startsWith(String(year))

  // Days used and awaiting per employee, for balances and the over-allowance flag.
  const takenByUser: Record<string, number> = {}
  const pendingByUser: Record<string, number> = {}
  for (const r of requests) {
    if (!inThisYear(r)) continue
    if (r.status === 'approved') takenByUser[r.user_id] = (takenByUser[r.user_id] ?? 0) + r.days_count
    if (r.status === 'pending') pendingByUser[r.user_id] = (pendingByUser[r.user_id] ?? 0) + r.days_count
  }

  const employees: EmployeeRow[] = profiles.map((p) => {
    const allowance = p.holiday_allowance ?? DEFAULT_ALLOWANCE
    const taken = takenByUser[p.id] ?? 0
    return {
      id: p.id,
      name: p.name || p.email,
      email: p.email,
      allowance,
      taken,
      pending: pendingByUser[p.id] ?? 0,
      remaining: Math.max(0, allowance - taken),
      // Live bookings, soonest first, so the admin can review and amend them.
      holidays: requests
        .filter((r) => r.user_id === p.id && r.status !== 'rejected')
        .sort((a, b) => a.start_date.localeCompare(b.start_date))
        .map((r) => ({
          id: r.id,
          start_date: r.start_date,
          end_date: r.end_date,
          days_count: r.days_count,
          status: r.status,
          reason: r.reason,
          created_by_admin: !!r.created_by_admin,
        })),
    }
  })

  const remainingByUser: Record<string, number> = {}
  for (const e of employees) remainingByUser[e.id] = e.remaining

  const pendingRequests = requests.filter((r) => r.status === 'pending')
  const decidedRequests = requests.filter((r) => r.status !== 'pending').slice(0, 20)

  // Build the permanent history. A decision is "superseded" when it is no
  // longer the request's current state — usually because the employee edited
  // and resubmitted after a rejection.
  type DecisionRow = {
    id: string; request_id: string | null; user_id: string; admin_id: string | null
    decision: 'approved' | 'rejected'; note: string | null
    start_date: string; end_date: string; days_count: number; created_at: string
    employee?: { name: string | null; email: string } | null
    admin?: { name: string | null; email: string } | null
  }

  const requestById = new Map(requests.map((r) => [r.id, r]))
  const latestSeen = new Set<string>()

  const visibleDecisions = ((decisionRows ?? []) as unknown as DecisionRow[]).filter(
    (d) => !hiddenIds.has(d.user_id)
  )

  const decisions: HolidayDecision[] = visibleDecisions.map((d) => {
    // Rows arrive newest first, so the first one seen per request is current.
    const isLatestForRequest = d.request_id ? !latestSeen.has(d.request_id) : false
    if (d.request_id) latestSeen.add(d.request_id)

    const request = d.request_id ? requestById.get(d.request_id) : undefined
    const superseded = !request || !isLatestForRequest || request.status !== d.decision

    return {
      id: d.id,
      request_id: d.request_id,
      user_id: d.user_id,
      admin_id: d.admin_id,
      decision: d.decision,
      note: d.note,
      start_date: d.start_date,
      end_date: d.end_date,
      days_count: d.days_count,
      created_at: d.created_at,
      employeeName: d.employee?.name || d.employee?.email || 'Unknown employee',
      adminName: d.admin?.name || d.admin?.email || null,
      superseded,
    }
  })

  // Approved and pending both appear on the calendar, styled differently.
  const entries: CalendarEntry[] = requests
    .filter((r) => r.status !== 'rejected')
    .map((r) => ({
      userId: r.user_id,
      name: r.profiles?.name || r.profiles?.email || 'Unknown',
      colour: colourForUser(r.user_id),
      startISO: r.start_date,
      endISO: r.end_date,
      status: r.status,
      days: r.days_count,
      reason: r.reason,
    }))

  const todayISO = toISODate(new Date())
  const offToday = requests.filter(
    (r) => r.status === 'approved' && r.start_date <= todayISO && r.end_date >= todayISO
  ).length
  const approvedDays = Object.values(takenByUser).reduce((total, n) => total + n, 0)

  const stats = [
    { label: 'To review',        value: pendingRequests.length, icon: Clock,         tone: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Off today',        value: offToday,               icon: Plane,         tone: 'text-[#1B4332]', bg: 'bg-[#1B4332]/10' },
    { label: `Days off ${year}`, value: approvedDays,           icon: CalendarCheck, tone: 'text-green-600', bg: 'bg-green-50' },
  ]

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        icon={CalendarRange}
        eyebrow="Admin"
        title="Team Holidays"
        description="Review requests and track the team's time off"
      />

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <HolidayTabs
        pendingRequests={pendingRequests}
        decidedRequests={decidedRequests}
        decisions={decisions}
        remainingByUser={remainingByUser}
        entries={entries}
        employees={employees}
        year={year}
      />
    </div>
  )
}
