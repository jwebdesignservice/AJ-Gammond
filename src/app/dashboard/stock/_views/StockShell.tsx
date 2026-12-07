import { Boxes } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import StockNav from '../_components/StockNav'
import { StockAccessProvider } from '../_components/StockAccess'
import { stockBase, stockPageAccess } from './access'

/** Header, tabs and view settings shared by every stock page in one view. */
export default async function StockShell({ admin, children }: { admin: boolean; children: React.ReactNode }) {
  await stockPageAccess(admin)

  return (
    <StockAccessProvider isAdmin={admin} base={stockBase(admin)}>
      <div className="space-y-5 pb-10">
        <PageHeader
          icon={Boxes}
          eyebrow={admin ? 'Admin' : undefined}
          title="Stock Counter"
          description="Keep track of every product you hold, what comes in and what goes out"
        />
        <StockNav />
        {children}
      </div>
    </StockAccessProvider>
  )
}
