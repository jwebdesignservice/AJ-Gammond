import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus, ChevronRight, ClipboardCheck, ClipboardList, Wind, LayoutDashboard, CalendarDays } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { fetchAllRows, requestTime } from '@/lib/stock'
import MySubmissions, { ChecklistRow, MyEntry, SiteRecordRow } from './MySubmissions'

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  // Only the columns the list shows. Full rows carry signatures and form data
  // (100-250 KB each), and fetching them all on every visit used up most of
  // the database's monthly data allowance. Filtering happens in the browser,
  // so changing a filter fetches nothing.
  const [checklists, siteRecords, { count: unseenHolidays }] = await Promise.all([
    fetchAllRows<ChecklistRow>((from, to) =>
      supabase
        .from('submissions')
        .select('id, created_at, status, name')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    fetchAllRows<SiteRecordRow>((from, to) =>
      supabase
        .from('site_records')
        .select('id, created_at, status, customer')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    // Manager-booked holidays this user has not acknowledged yet.
    supabase
      .from('holiday_requests')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user?.id)
      .eq('created_by_admin', true)
      .is('acknowledged_at', null),
  ])

  // Combine and sort by date
  const entries: MyEntry[] = [
    ...checklists.data.map((data) => ({ type: 'checklist' as const, data })),
    ...siteRecords.data.map((data) => ({ type: 'site_record' as const, data })),
  ].sort((a, b) =>
    new Date(b.data.created_at).getTime() - new Date(a.data.created_at).getTime()
  )

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        icon={LayoutDashboard}
        title="My Dashboard"
        description="Submit and track your daily checklists and site record sheets"
      />

      {!!unseenHolidays && (
        <Link
          href="/dashboard/holidays"
          className="flex items-center gap-3 rounded-[3px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100 transition-colors"
        >
          <CalendarDays className="w-4 h-4 flex-shrink-0 text-amber-600" />
          <span className="flex-1">
            Your manager has booked {unseenHolidays === 1 ? 'a holiday' : `${unseenHolidays} holidays`} for you.
          </span>
          <span className="font-semibold whitespace-nowrap">View</span>
          <ChevronRight className="w-4 h-4 text-amber-600" />
        </Link>
      )}

      {/* Action Cards — even 3-up row on desktop, stacked on mobile */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { href: '/dashboard/new',            icon: ClipboardCheck, title: 'Daily Checklist Trenchers',       hint: 'Safety & machine checks' },
          { href: '/dashboard/dustcollectors', icon: Wind,           title: 'Daily Checklist Dust Collectors', hint: 'Safety & machine checks' },
          { href: '/dashboard/site-record',    icon: ClipboardList,  title: 'Site Record Sheet',               hint: 'Work records & measurements' },
        ].map(({ href, icon: Icon, title, hint }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-3 bg-white border border-gray-200 rounded-[3px] p-4 hover:border-[#1B4332] hover:shadow-md transition-all"
          >
            <div className="w-10 h-10 bg-[#1B4332] rounded-[3px] flex items-center justify-center flex-shrink-0">
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 text-sm leading-snug">{title}</p>
              <p className="text-gray-500 text-xs mt-0.5">{hint}</p>
            </div>
            <Plus className="w-4 h-4 text-gray-300 group-hover:text-[#1B4332] transition-colors flex-shrink-0" />
          </Link>
        ))}
      </div>

      <MySubmissions
        entries={entries}
        now={requestTime()}
        initial={{ search: one(params.search), filter: one(params.filter), type: one(params.type) }}
      />
    </div>
  )
}
