export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import HolidayPlanner from './HolidayPlanner'
import StatCard from '@/components/StatCard'
import { HolidayRequest } from '@/lib/types'
import { Wallet, CheckCircle2, Clock, Plane, CalendarDays } from 'lucide-react'
import PageHeader from '@/components/PageHeader'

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
      <PageHeader
        icon={CalendarDays}
        title="My Holidays"
        description={`Request time off and track your remaining days for ${year}`}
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
