export const dynamic = 'force-dynamic'

import HistoryView, { type HistorySearchParams } from '../_views/HistoryView'

export default function StockHistoryPage({ searchParams }: { searchParams: HistorySearchParams }) {
  return <HistoryView admin={false} searchParams={searchParams} />
}
