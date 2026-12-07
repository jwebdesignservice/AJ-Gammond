import { stockPageAccess } from './access'
import { fetchAllRows, isMissingStockTables } from '@/lib/stock'
import LookupManager, { LookupEntry } from '../_components/LookupManager'
import { SetupNotice } from '../_components/ui'

/** Categories and locations. Admin view only. */
export default async function SettingsView() {
  const { supabase } = await stockPageAccess(true)

  const [categories, locations, items] = await Promise.all([
    supabase.from('stock_categories').select('id, name').order('name'),
    supabase.from('stock_locations').select('id, name').order('name'),
    fetchAllRows((from, to) =>
      supabase.from('stock_items').select('category_id, location_id').eq('archived', false).order('id').range(from, to)
    ),
  ])

  if (isMissingStockTables(categories.error)) return <SetupNotice />

  // How many live items use each entry, so admins know what a delete affects.
  const usage = (key: 'category_id' | 'location_id') => {
    const counts = new Map<string, number>()
    for (const row of (items.data ?? []) as { category_id: string | null; location_id: string | null }[]) {
      const id = row[key]
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return counts
  }
  const categoryUse = usage('category_id')
  const locationUse = usage('location_id')

  const withCounts = (rows: { id: string; name: string }[] | null, counts: Map<string, number>): LookupEntry[] =>
    (rows ?? []).map((r) => ({ ...r, itemCount: counts.get(r.id) ?? 0 }))

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <LookupManager
        table="stock_categories"
        title="Categories"
        description="Group similar items, e.g. Cutting parts, Filters, PPE, Fluids."
        placeholder="New category name"
        entries={withCounts(categories.data, categoryUse)}
      />
      <LookupManager
        table="stock_locations"
        title="Locations"
        description="Where stock is kept, e.g. Yard container 1, Workshop, Van 3."
        placeholder="New location name"
        entries={withCounts(locations.data, locationUse)}
      />
    </div>
  )
}
