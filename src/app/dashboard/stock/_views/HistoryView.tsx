import {
  StockMovementRow, fetchAllRows, isMissingStockTables, normaliseMovement, parseHistoryFilters,
  requestTime, stockHistoryQuery,
} from '@/lib/stock'
import StockHistory from '../_components/StockHistory'
import { SetupNotice } from '../_components/ui'
import { stockPageAccess } from './access'

const PAGE = 300
const MAX_ON_SCREEN = 5000

export type HistorySearchParams = Promise<{ limit?: string; type?: string; days?: string }>

/** Every stock movement, newest first. Export shows in the admin view only. */
export default async function HistoryView({
  admin, searchParams,
}: { admin: boolean; searchParams: HistorySearchParams }) {
  const { supabase } = await stockPageAccess(admin)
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
