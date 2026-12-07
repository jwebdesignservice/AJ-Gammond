export const dynamic = 'force-dynamic'

import { requireStaffPage } from '@/lib/admin'
import {
  StockMovementRow, fetchAllRows, isMissingStockTables, normaliseMovement, parseHistoryFilters,
  requestTime, stockHistoryQuery,
} from '@/lib/stock'
import StockHistory from '../_components/StockHistory'
import { SetupNotice } from '../_components/ui'

const PAGE = 300
const MAX_ON_SCREEN = 5000

export default async function StockHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ limit?: string; type?: string; days?: string }>
}) {
  const { supabase } = await requireStaffPage()
  const { limit: rawLimit, type, days } = await searchParams
  const limit = Math.min(Math.max(Number(rawLimit) || PAGE, PAGE), MAX_ON_SCREEN)
  const filters = parseHistoryFilters({ type, days })
  const now = requestTime()

  // Read one extra row to know whether there is more to load.
  const { data, error } = await fetchAllRows<StockMovementRow>(
    (from, to) => stockHistoryQuery(supabase, filters, now).range(from, to),
    limit + 1
  )

  if (isMissingStockTables(error)) return <SetupNotice />
  if (error) throw new Error(error.message)

  const rows = data.map(normaliseMovement)

  return (
    <StockHistory
      movements={rows.slice(0, limit)}
      hasMore={rows.length > limit}
      limit={limit}
      nextLimit={Math.min(limit + PAGE, MAX_ON_SCREEN)}
      atMax={limit >= MAX_ON_SCREEN}
      type={filters.type ?? ''}
      days={filters.days ? String(filters.days) : ''}
    />
  )
}
