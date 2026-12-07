export const dynamic = 'force-dynamic'

import { requireStaffPage } from '@/lib/admin'
import {
  StockCategory, StockLocation, fetchAllRows, isMissingStockTables, normaliseItem, stockItemColumns,
} from '@/lib/stock'
import StockItems from './_components/StockItems'
import { SetupNotice } from './_components/ui'

export default async function StockPage() {
  const { supabase, isAdmin } = await requireStaffPage()

  const [items, categories, locations] = await Promise.all([
    fetchAllRows((from, to) => {
      let query = supabase.from('stock_items').select(stockItemColumns(isAdmin))
      // Only admins can archive and restore, so only they see archived items.
      if (!isAdmin) query = query.eq('archived', false)
      return query.order('name').order('id').range(from, to)
    }),
    supabase.from('stock_categories').select('*').order('name'),
    supabase.from('stock_locations').select('*').order('name'),
  ])

  if (isMissingStockTables(items.error)) return <SetupNotice />
  if (items.error) throw new Error(items.error.message)

  return (
    <StockItems
      items={(items.data as Record<string, unknown>[]).map(normaliseItem)}
      categories={(categories.data ?? []) as StockCategory[]}
      locations={(locations.data ?? []) as StockLocation[]}
    />
  )
}
