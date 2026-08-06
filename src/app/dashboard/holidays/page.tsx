export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import HolidayPlanner from './HolidayPlanner'
import StatCard from '@/components/StatCard'
import { HolidayRequest } from '@/lib/types'
import { Wallet, CheckCircle2, Clock, Plane, LayoutDashboard, ClipboardList, CalendarDays } from 'lucide-react'
import SectionSwitch from '@/components/SectionSwitch'

const DEFAULT_ALLOWANCE = 28

export default async function HolidaysPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: profile }, { data: rows }] = await Promise.all([
    supabase.from('profiles').select('holiday_allowance').eq('id', user.id).single(),
    supabase
      .from('holiday_requests')
      .select('*')
      .eq('user_id', user.id)
      .order('start_date', { ascending: false }),
  ])

  const requests = (rows ?? []) as HolidayRequest[]

  // Allowance runs per calendar year, so only this year's bookings count.
  const year = new Date().getFullYear()
  const thisYear = requests.filter((r) => r.start_date.startsWith(String(year)))
  const sum = (list: HolidayRequest[]) => list.reduce((total, r) => total + r.days_count, 0)

  // Manager-booked holidays not yet acknowledged — already in `requests`, so
  // no extra query needed for the badge.
  const unseen = requests.filter((r) => r.created_by_admin && !r.acknowledged_at).length

  const allowance = profile?.holiday_allowance ?? DEFAULT_ALLOWANCE
  const taken = sum(thisYear.filter((r) => r.status === 'approved'))
  const awaiting = sum(thisYear.filter((r) => r.status === 'pending'))
  const remaining = Math.max(0, allowance - taken)

  const stats = [
    { label: 'Allowance', value: allowance, icon: Wallet,       tone: 'text-gray-900',  bg: 'bg-gray-100' },
    { label: 'Taken',     value: taken,     icon: CheckCircle2, tone: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Pending',   value: awaiting,  icon: Clock,        tone: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Remaining', value: remaining, icon: Plane,        tone: 'text-[#1B4332]', bg: 'bg-[#1B4332]/10' },
  ]

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center gap-3 pt-2">
        <div className="w-10 h-10 bg-[#1B4332] rounded-[3px] flex items-center justify-center flex-shrink-0">
          <LayoutDashboard className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Dashboard</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Request time off and track your remaining days for {year}
          </p>
        </div>
      </div>

      <SectionSwitch
        tabs={[
          { href: '/dashboard', label: 'My Submissions', icon: ClipboardList },
          { href: '/dashboard/holidays', label: 'Holiday Planner', icon: CalendarDays, count: unseen, active: true },
        ]}
      />

      {/* Allowance summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <HolidayPlanner requests={requests} remaining={remaining} />
    </div>
  )
}
