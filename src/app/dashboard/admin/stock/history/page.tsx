export const dynamic = 'force-dynamic'

import HistoryView, { type HistorySearchParams } from '@/app/dashboard/stock/_views/HistoryView'

export default function StockHistoryPage({ searchParams }: { searchParams: HistorySearchParams }) {
  return <HistoryView admin searchParams={searchParams} />
}
