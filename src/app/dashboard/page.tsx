import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Plus, FileText, ChevronRight, ClipboardCheck, ClipboardList, Wind, LayoutDashboard, CalendarDays } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import StatusBadge from '@/components/StatusBadge'
import DateFilter from '@/components/DateFilter'
import { Submission, SiteRecord } from '@/lib/types'
import { Suspense } from 'react'

function getDateRange(filter: string): { from: string; to: string } | null {
  const now = new Date()
  if (filter === 'today') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    const end = new Date(now)
    end.setHours(23, 59, 59, 999)
    return { from: start.toISOString(), to: end.toISOString() }
  }
  if (filter === 'week') {
    const start = new Date(now)
    const day = start.getDay()
    const diff = start.getDate() - day + (day === 0 ? -6 : 1)
    start.setDate(diff)
    start.setHours(0, 0, 0, 0)
    return { from: start.toISOString(), to: now.toISOString() }
  }
  if (filter === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    return { from: start.toISOString(), to: now.toISOString() }
  }
  return null
}

// The list only needs these columns (see the queries below).
type ChecklistRow = Pick<Submission, 'id' | 'created_at' | 'status' | 'name'>
type SiteRecordRow = Pick<SiteRecord, 'id' | 'created_at' | 'status' | 'customer'>

type CombinedEntry =
  | { type: 'checklist'; data: ChecklistRow }
  | { type: 'site_record'; data: SiteRecordRow }

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; type?: string }>
}) {
  const { filter = 'all', type = 'all' } = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  const range = getDateRange(filter)

  const showChecklists  = type === 'all' || type === 'checklist'
  const showSiteRecords = type === 'all' || type === 'site_record'

  // Only the columns the list shows. Full rows carry signatures and form data
  // (100-250 KB each), and fetching them all on every visit used up most of
  // the database's monthly data allowance.
  // Fetch checklists (skip if type filter excludes them)
  let checklistQuery = supabase
    .from('submissions')
    .select('id, created_at, status, name')
    .eq('user_id', user?.id)
    .order('created_at', { ascending: false })

  if (range) {
    checklistQuery = checklistQuery.gte('created_at', range.from).lte('created_at', range.to)
  }

  // Fetch site records (skip if type filter excludes them)
  let siteRecordQuery = supabase
    .from('site_records')
    .select('id, created_at, status, customer')
    .eq('user_id', user?.id)
    .order('created_at', { ascending: false })

  if (range) {
    siteRecordQuery = siteRecordQuery.gte('created_at', range.from).lte('created_at', range.to)
  }

  const [checklistResult, siteRecordResult, { count: unseenHolidays }] = await Promise.all([
    showChecklists  ? checklistQuery  : Promise.resolve({ data: [] }),
    showSiteRecords ? siteRecordQuery : Promise.resolve({ data: [] }),
    // Manager-booked holidays this user has not acknowledged yet.
    supabase
      .from('holiday_requests')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user?.id)
      .eq('created_by_admin', true)
      .is('acknowledged_at', null),
  ])

  const submissions  = checklistResult.data
  const siteRecords  = siteRecordResult.data

  // Combine and sort by date
  const combined: CombinedEntry[] = [
    ...(submissions || []).map((s: ChecklistRow) => ({ type: 'checklist' as const, data: s })),
    ...(siteRecords || []).map((r: SiteRecordRow) => ({ type: 'site_record' as const, data: r })),
  ].sort((a, b) =>
    new Date(b.data.created_at).getTime() - new Date(a.data.created_at).getTime()
  )

  const filterLabel: Record<string, string> = {
    all: 'all time',
    today: 'today',
    week: 'this week',
    month: 'this month',
  }

  const typeLabel: Record<string, string> = {
    all: '',
    checklist: 'checklists only',
    site_record: 'site records only',
  }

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

      {/* Filters */}
      <Suspense>
        <DateFilter />
      </Suspense>

      {/* Combined submissions list */}
      {combined.length === 0 ? (
        <div className="card text-center py-14">
          <div className="w-16 h-16 bg-gray-100 rounded-[3px] flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="font-semibold text-gray-900 mb-1">
            No submissions {filter !== 'all' ? `for ${filterLabel[filter]}` : 'yet'}
          </h3>
          <p className="text-gray-500 text-sm mb-6">
            {filter !== 'all'
              ? 'Try selecting a different date range above.'
              : 'Your submitted forms will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-gray-500 font-medium px-1">
            {combined.length} submission{combined.length !== 1 ? 's' : ''}{' '}
            {filter !== 'all' && `· ${filterLabel[filter]}`}
            {type !== 'all' && ` · ${typeLabel[type]}`}
          </p>
          {combined.map((entry) => {
            const isChecklist = entry.type === 'checklist'
            const isDraft = entry.data.status === 'draft'
            // Drafts open straight into the editor so the user can add more
            // daily entries and submit when ready.
            const href = isChecklist
              ? `/dashboard/submission/${entry.data.id}`
              : isDraft
              ? `/dashboard/site-record/${entry.data.id}/edit`
              : `/dashboard/site-record/${entry.data.id}`

            return (
              <Link
                key={`${entry.type}-${entry.data.id}`}
                href={href}
                className="card-hover flex items-center gap-4"
              >
                <div className="w-10 h-10 bg-gray-100 rounded-[3px] flex items-center justify-center flex-shrink-0">
                  {isChecklist
                    ? <ClipboardCheck className="w-5 h-5 text-gray-500" />
                    : <ClipboardList className="w-5 h-5 text-gray-500" />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      {isChecklist ? 'Checklist' : 'Site Record'}
                    </span>
                  </div>
                  <p className="font-semibold text-gray-900 text-sm">
                    {new Date(entry.data.created_at).toLocaleDateString('en-GB', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {new Date(entry.data.created_at).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {entry.type === 'site_record' && entry.data.customer
                      ? ` · ${entry.data.customer}`
                      : entry.type === 'checklist' && entry.data.name
                      ? ` · ${entry.data.name}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <StatusBadge status={entry.data.status} />
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
