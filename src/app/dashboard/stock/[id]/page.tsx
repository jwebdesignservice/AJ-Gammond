export const dynamic = 'force-dynamic'

import { notFound } from 'next/navigation'
import { requireStaffPage } from '@/lib/admin'
import {
  StockCategory, StockLocation, StockMovementRow, isMissingStockTables, normaliseItem, normaliseMovement,
  stockItemColumns, windowStart,
} from '@/lib/stock'
import ItemDetail from '../_components/ItemDetail'
import { SetupNotice } from '../_components/ui'

export default async function StockItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { supabase, isAdmin } = await requireStaffPage()

  const [item, categories, locations, movements] = await Promise.all([
    supabase.from('stock_items').select(stockItemColumns(isAdmin)).eq('id', id).maybeSingle(),
    supabase.from('stock_categories').select('*').order('name'),
    supabase.from('stock_locations').select('*').order('name'),
    supabase
      .from('stock_movements')
      .select('*, item:item_id (id, name, unit, sku), person:created_by (name, email)')
      .eq('item_id', id)
      .order('created_at', { ascending: false })
      .limit(500),
  ])

  if (isMissingStockTables(item.error)) return <SetupNotice />
  if (!item.data) notFound()

  const history = ((movements.data ?? []) as StockMovementRow[]).map(normaliseMovement)

  // Received / used over the last 30 days gives a feel for how fast it moves.
  const since = windowStart(30)
  const recent = history.filter((m) => new Date(m.created_at).getTime() >= since)
  const last30 = {
    received: recent.filter((m) => m.type === 'in').reduce((t, m) => t + m.change, 0),
    used: recent.filter((m) => m.type === 'out').reduce((t, m) => t - m.change, 0),
  }

  return (
    <ItemDetail
      item={normaliseItem(item.data as unknown as Record<string, unknown>)}
      categories={(categories.data ?? []) as StockCategory[]}
      locations={(locations.data ?? []) as StockLocation[]}
      movements={history}
      last30={last30}
    />
  )
}
