export const dynamic = 'force-dynamic'

import { requireAdminPage } from '@/lib/admin'
import { StockCategory, StockLocation, isMissingStockTables, normaliseItem } from '@/lib/stock'
import StockItems from './_components/StockItems'
import { SetupNotice } from './_components/ui'

export default async function StockPage() {
  const { supabase } = await requireAdminPage()

  const [items, categories, locations] = await Promise.all([
    supabase.from('stock_items').select('*').order('name'),
    supabase.from('stock_categories').select('*').order('name'),
    supabase.from('stock_locations').select('*').order('name'),
  ])

  if (isMissingStockTables(items.error)) return <SetupNotice />
  if (items.error) throw new Error(items.error.message)

  return (
    <StockItems
      items={(items.data ?? []).map(normaliseItem)}
      categories={(categories.data ?? []) as StockCategory[]}
      locations={(locations.data ?? []) as StockLocation[]}
    />
  )
}
