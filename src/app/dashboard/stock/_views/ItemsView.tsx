import {
  StockCategory, StockLocation, fetchAllRows, isMissingStockTables, normaliseItem, stockItemColumns,
} from '@/lib/stock'
import StockItems from '../_components/StockItems'
import { SetupNotice } from '../_components/ui'
import { stockPageAccess } from './access'

/** The item list. Costs and archived items only load in the admin view. */
export default async function ItemsView({ admin }: { admin: boolean }) {
  const { supabase } = await stockPageAccess(admin)

  const [items, categories, locations] = await Promise.all([
    fetchAllRows((from, to) => {
      let query = supabase.from('stock_items').select(stockItemColumns(admin))
      // Archiving and restoring happen in the admin view, so only it lists
      // archived items.
      if (!admin) query = query.eq('archived', false)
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
