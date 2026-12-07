import {
  StockCategory, StockLocation, StockTake as StockTakeRow, fetchAllRows, isMissingStockTables, normaliseItem,
  stockItemColumns,
} from '@/lib/stock'
import StockTake from '../_components/StockTake'
import { SetupNotice } from '../_components/ui'
import { stockPageAccess } from './access'

/** Stock take. Counting never needs costs, in either view. */
export default async function CountView({ admin }: { admin: boolean }) {
  const { supabase } = await stockPageAccess(admin)

  const [items, categories, locations, takes] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase.from('stock_items').select(stockItemColumns(false)).eq('archived', false).order('name').order('id').range(from, to)
    ),
    supabase.from('stock_categories').select('*').order('name'),
    supabase.from('stock_locations').select('*').order('name'),
    supabase
      .from('stock_takes')
      .select('*, person:created_by (name, email)')
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  if (isMissingStockTables(items.error)) return <SetupNotice />
  if (items.error) throw new Error(items.error.message)

  return (
    <StockTake
      items={(items.data as Record<string, unknown>[]).map(normaliseItem)}
      categories={(categories.data ?? []) as StockCategory[]}
      locations={(locations.data ?? []) as StockLocation[]}
      recentTakes={(takes.data ?? []) as StockTakeRow[]}
    />
  )
}
