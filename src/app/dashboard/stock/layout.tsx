import { Boxes } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { requireStaffPage } from '@/lib/admin'
import StockNav from './_components/StockNav'
import { StockAccessProvider } from './_components/StockAccess'

export default async function StockLayout({ children }: { children: React.ReactNode }) {
  // Every member of staff can use the stock counter. Admin-only parts are
  // hidden for operatives, and each page, action and RLS check again.
  const { isAdmin } = await requireStaffPage()

  return (
    <StockAccessProvider isAdmin={isAdmin}>
      <div className="space-y-5 pb-10">
        <PageHeader
          icon={Boxes}
          eyebrow={isAdmin ? 'Admin' : undefined}
          title="Stock Counter"
          description="Keep track of every product you hold, what comes in and what goes out"
        />
        <StockNav />
        {children}
      </div>
    </StockAccessProvider>
  )
}
