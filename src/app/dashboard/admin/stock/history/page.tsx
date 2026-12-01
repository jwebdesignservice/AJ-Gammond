export const dynamic = 'force-dynamic'

import { requireAdminPage } from '@/lib/admin'
import { StockMovementRow, isMissingStockTables, normaliseMovement, requestTime } from '@/lib/stock'
import StockHistory from '../_components/StockHistory'
import { SetupNotice } from '../_components/ui'

const PAGE = 300

export default async function StockHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ limit?: string }>
}) {
  const { supabase } = await requireAdminPage()
  const { limit: rawLimit } = await searchParams
  const limit = Math.min(Math.max(Number(rawLimit) || PAGE, PAGE), 5000)

  const { data, error } = await supabase
    .from('stock_movements')
    .select('*, item:item_id (id, name, unit, sku), person:created_by (name, email)')
    .order('created_at', { ascending: false })
    .limit(limit + 1)

  if (isMissingStockTables(error)) return <SetupNotice />
  if (error) throw new Error(error.message)

  const rows = ((data ?? []) as StockMovementRow[]).map(normaliseMovement)

  return (
    <StockHistory
      movements={rows.slice(0, limit)}
      hasMore={rows.length > limit}
      nextLimit={limit + PAGE}
      now={requestTime()}
    />
  )
}
