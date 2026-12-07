import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Inbox } from 'lucide-react'
import { SubmissionStatus } from '@/lib/types'
import { fetchAllRows, requestTime } from '@/lib/stock'
import PageHeader from '@/components/PageHeader'
import SubmissionsList, { AdminListItem } from './SubmissionsList'

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)

type Row = {
  id: string
  name?: string | null
  customer?: string | null
  status: SubmissionStatus
  created_at: string
  profiles: { email: string | null; name: string | null } | null
}

export default async function AdminPage({ searchParams }: PageProps) {
  const params = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user?.id)
    .single()

  if (profile?.role !== 'admin') {
    redirect('/dashboard')
  }

  // Every submitted form, with only the columns the list shows. Filtering
  // happens in the browser, so searching and switching filters is instant
  // and does not fetch anything again.
  const [{ data: submissions }, { data: siteRecords }] = await Promise.all([
    fetchAllRows<Row>((from, to) =>
      supabase
        .from('submissions')
        .select('id, name, status, created_at, profiles:user_id (email, name)')
        .neq('status', 'draft')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
    fetchAllRows<Row>((from, to) =>
      supabase
        .from('site_records')
        .select('id, customer, status, created_at, profiles:user_id (email, name)')
        .neq('status', 'draft')
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to)
    ),
  ])

  const toItem = (row: Row, type: AdminListItem['type']): AdminListItem => ({
    id: row.id,
    type,
    name: (type === 'checklist' ? row.name : row.customer) || 'Untitled',
    email: row.profiles?.email || '',
    userName: row.profiles?.name || '',
    status: row.status,
    created_at: row.created_at,
  })

  const items = [
    ...submissions.map((s) => toItem(s, 'checklist')),
    ...siteRecords.map((r) => toItem(r, 'site_record')),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Inbox}
        eyebrow="Admin"
        title="Review Submissions"
        description="Checklists and site record sheets submitted by the team"
      />

      <SubmissionsList
        items={items}
        now={requestTime()}
        initial={{ search: one(params.search), type: one(params.type), status: one(params.status), range: one(params.range) }}
      />
    </div>
  )
}
