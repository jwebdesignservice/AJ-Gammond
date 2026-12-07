import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import { UserProfile } from '@/lib/types'
import { countLowStock } from '@/lib/stock'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  const userProfile: UserProfile | null = profile ? {
    id: profile.id,
    email: profile.email,
    name: profile.name,
    role: profile.role,
    created_at: profile.created_at,
  } : null

  const isAdmin = userProfile?.role === 'admin'

  // Badge counts for the sidebar. Admin-only counts are skipped for everyone
  // else rather than fetched and hidden.
  const [
    { count: unseenHolidays },
    pendingSubmissions,
    pendingHolidayRequests,
    lowStock,
  ] = await Promise.all([
    // Holidays a manager booked that this user has not seen yet.
    supabase
      .from('holiday_requests')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('created_by_admin', true)
      .is('acknowledged_at', null),
    isAdmin
      ? Promise.all([
          supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
          supabase.from('site_records').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        ]).then(([a, b]) => (a.count ?? 0) + (b.count ?? 0))
      : Promise.resolve(0),
    isAdmin
      ? supabase
          .from('holiday_requests')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'pending')
          .then(({ count }) => count ?? 0)
      : Promise.resolve(0),
    // Everyone uses the stock counter, so everyone sees the low-stock count.
    userProfile ? countLowStock(supabase) : Promise.resolve(0),
  ])

  return (
    <div className="min-h-screen bg-gray-50 lg:pl-64 print:pl-0 print:bg-white">
      <Sidebar
        user={userProfile}
        unseenHolidays={unseenHolidays ?? 0}
        pendingSubmissions={pendingSubmissions}
        pendingHolidayRequests={pendingHolidayRequests}
        lowStock={lowStock}
      />
      {/* 96% of the space beside the sidebar. The submission forms and the
          submission views keep their own narrower width (max-w-2xl / 4xl):
          the admin views are what the PDF download captures. */}
      <main className="w-[96%] mx-auto py-5 lg:py-8 print:w-full print:p-0">
        {children}
      </main>
    </div>
  )
}
