import { Boxes } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { requireAdminPage } from '@/lib/admin'
import StockNav from './_components/StockNav'

export default async function StockLayout({ children }: { children: React.ReactNode }) {
  // Admin only. Each page checks again, and RLS guards the data itself.
  await requireAdminPage()

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        icon={Boxes}
        eyebrow="Admin"
        title="Stock Counter"
        description="Keep track of every product you hold, what comes in and what goes out"
      />
      <StockNav />
      {children}
    </div>
  )
}
