'use server'

import { revalidatePath } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import {
  fetchAllRows, normaliseMovement, parseHistoryFilters, requestTime, stockHistoryQuery,
  type StockMovementRow, type StockMovementType,
} from '@/lib/stock'

type Result = { error?: string }

/**
 * Every action re-checks who is asking. Operatives (any signed-in member of
 * staff) can view, add and edit items and change stock; costs, archiving,
 * deleting, import, export and categories / locations are for admins only.
 * RLS enforces the same rules; these checks give a clear message.
 */
async function requireStaff() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, userId: null, isAdmin: false, error: 'You are not signed in.' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile) return { supabase, userId: null, isAdmin: false, error: 'Your account has no staff profile.' }
  return { supabase, userId: user.id, isAdmin: profile.role === 'admin', error: null as string | null }
}

async function requireAdmin() {
  const staff = await requireStaff()
  if (staff.error || !staff.isAdmin) {
    return { ...staff, userId: null, error: staff.error ?? 'Only an administrator can do that.' }
  }
  return staff
}

/** Saves an item's unit cost in the admin-only cost table (none = no row). */
async function saveUnitCost(supabase: SupabaseClient, itemId: string, unitCost: number | null) {
  const { error } = unitCost === null
    ? await supabase.from('stock_item_costs').delete().eq('item_id', itemId)
    : await supabase
        .from('stock_item_costs')
        .upsert({ item_id: itemId, unit_cost: unitCost, updated_at: new Date().toISOString() })
  return error
}

/** Refreshes every stock screen and the sidebar's low-stock badge. */
function refresh() {
  revalidatePath('/dashboard', 'layout')
}

/** Turns database errors into something an admin can act on. */
function friendly(error: { code?: string; message: string }, what = 'item') {
  if (error.code === '23505') {
    return what === 'item'
      ? 'Another item already uses that code / SKU.'
      : `There is already a ${what} with that name.`
  }
  if (error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST202') {
    return 'The stock tables are not set up yet. Run the stock migrations (007 and 008) in Supabase first.'
  }
  return error.message
}

const clean = (v: string | null | undefined) => {
  const t = (v ?? '').trim()
  return t === '' ? null : t
}

/** '' -> null, otherwise a finite number >= 0, or an error message. */
function parseAmount(raw: string | number | null | undefined, label: string): { value: number | null; error?: string } {
  if (raw === null || raw === undefined || String(raw).trim() === '') return { value: null }
  const n = Number(String(raw).replace(/[£$€,\s]/g, ''))
  if (!Number.isFinite(n)) return { value: null, error: `${label} must be a number.` }
  if (n < 0) return { value: null, error: `${label} cannot be negative.` }
  return { value: Math.round(n * 100) / 100 }
}

/** A unit is a word (each, box, metre…); a bare number is almost always a quantity typed in the wrong box. */
function unitError(unit: string | null) {
  if (unit && /^[\d.,\s£]+$/.test(unit)) {
    return 'The unit should be a word like each, box or metre, not a number.'
  }
  return null
}

type LookupTable = 'stock_categories' | 'stock_locations'

/** Finds a category / location by name (any case), creating it if new. */
async function resolveLookup(
  supabase: SupabaseClient,
  table: LookupTable,
  name: string | null,
  cache?: Map<string, string>
): Promise<{ id: string | null; error?: string }> {
  const wanted = clean(name)
  if (!wanted) return { id: null }
  const key = wanted.toLowerCase()
  if (cache?.has(key)) return { id: cache.get(key)! }

  const { data: existing, error: readError } = await supabase.from(table).select('id, name')
  if (readError) return { id: null, error: friendly(readError, 'name') }

  const match = (existing as { id: string; name: string }[]).find((r) => r.name.trim().toLowerCase() === key)
  if (match) {
    cache?.set(key, match.id)
    return { id: match.id }
  }

  const { data: inserted, error } = await supabase.from(table).insert({ name: wanted }).select('id').single()
  if (error) return { id: null, error: friendly(error, table === 'stock_categories' ? 'category' : 'location') }
  cache?.set(key, inserted.id)
  return { id: inserted.id }
}

// ── Items ────────────────────────────────────────────────────────────────

export interface ItemInput {
  id?: string
  name: string
  sku: string
  description: string
  unit: string
  /** An existing category id, or null. Ignored when newCategory is set. */
  categoryId: string | null
  newCategory?: string
  locationId: string | null
  newLocation?: string
  minQuantity: string
  /**
   * Sent only from the admin view, where the cost field is shown. Left out,
   * the item's cost is not touched, so editing in the staff view (where an
   * admin sees what operatives see) never clears a cost.
   */
  unitCost?: string
  supplier: string
  notes: string
  /** Create only. Quantity changes after that go through stock movements. */
  openingQuantity?: string
}

export async function saveStockItem(input: ItemInput): Promise<Result & { id?: string; warning?: string }> {
  const { supabase, userId, isAdmin, error: authError } = await requireStaff()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }
  if (!isAdmin && (clean(input.newCategory) || clean(input.newLocation))) {
    return { error: 'Only an administrator can add new categories or locations. Pick an existing one.' }
  }

  const name = clean(input.name)
  if (!name) return { error: 'Please give the item a name.' }
  const badUnit = unitError(clean(input.unit))
  if (badUnit) return { error: badUnit }

  const min = parseAmount(input.minQuantity, 'Reorder level')
  if (min.error) return { error: min.error }
  // Only admins set the unit cost, and only from a form that showed it.
  // Anything else leaves the cost as it is.
  const setsCost = isAdmin && input.unitCost !== undefined
  const cost = setsCost ? parseAmount(input.unitCost, 'Unit cost') : { value: null }
  if ('error' in cost && cost.error) return { error: cost.error }

  const category = clean(input.newCategory)
    ? await resolveLookup(supabase, 'stock_categories', input.newCategory ?? null)
    : { id: input.categoryId || null }
  if ('error' in category && category.error) return { error: category.error }

  const location = clean(input.newLocation)
    ? await resolveLookup(supabase, 'stock_locations', input.newLocation ?? null)
    : { id: input.locationId || null }
  if ('error' in location && location.error) return { error: location.error }

  const fields = {
    name,
    sku: clean(input.sku),
    description: clean(input.description),
    unit: clean(input.unit) ?? 'each',
    category_id: category.id,
    location_id: location.id,
    min_quantity: min.value,
    supplier: clean(input.supplier),
    notes: clean(input.notes),
  }

  // Editing: quantity is deliberately left alone.
  if (input.id) {
    const { error } = await supabase.from('stock_items').update(fields).eq('id', input.id)
    if (error) return { error: friendly(error) }
    if (setsCost) {
      const costError = await saveUnitCost(supabase, input.id, cost.value)
      if (costError) return { error: friendly(costError) }
    }
    refresh()
    return { id: input.id }
  }

  const opening = parseAmount(input.openingQuantity, 'Opening quantity')
  if (opening.error) return { error: opening.error }
  const quantity = opening.value ?? 0

  // New items start at zero; the opening stock is then recorded as a stock
  // movement, so it appears in the history like every other change.
  const { data: created, error } = await supabase
    .from('stock_items')
    .insert({ ...fields, quantity: 0, created_by: userId })
    .select('id')
    .single()
  if (error) return { error: friendly(error) }

  const warnings: string[] = []
  if (setsCost && cost.value !== null) {
    const costError = await saveUnitCost(supabase, created.id, cost.value)
    if (costError) warnings.push(`its unit cost (${costError.message})`)
  }
  if (quantity > 0) {
    const { error: openingError } = await supabase.rpc('record_stock_movement', {
      p_item_id: created.id,
      p_type: 'initial',
      p_quantity: quantity,
      p_note: 'Opening stock',
    })
    if (openingError) warnings.push(`its opening stock (${openingError.message})`)
  }

  refresh()
  return {
    id: created.id,
    warning: warnings.length
      ? `The item was added, but ${warnings.join(' and ')} could not be saved. Open the item to set it again.`
      : undefined,
  }
}

export async function recordStockMovement(
  itemId: string,
  type: Exclude<StockMovementType, 'initial'>,
  quantity: string | number,
  note: string,
  reference: string
): Promise<Result> {
  const { supabase, userId, error: authError } = await requireStaff()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }

  const raw = String(quantity).trim()
  if (raw === '') return { error: 'Please enter a quantity.' }
  const n = Number(raw.replace(/,/g, ''))
  if (!Number.isFinite(n)) return { error: 'The quantity must be a number.' }
  if (type === 'adjust' && n === 0) return { error: 'An adjustment of zero changes nothing.' }
  // An adjustment needs a reason so the history makes sense later.
  if (type === 'adjust' && !note.trim()) return { error: 'Please add a reason for the adjustment.' }

  const { error } = await supabase.rpc('record_stock_movement', {
    p_item_id: itemId,
    p_type: type,
    p_quantity: Math.round(n * 100) / 100,
    p_note: note,
    p_reference: reference,
  })
  if (error) return { error: friendly(error) }

  refresh()
  return {}
}

export async function setStockItemArchived(itemId: string, archived: boolean): Promise<Result> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }

  const { error } = await supabase.from('stock_items').update({ archived }).eq('id', itemId)
  if (error) return { error: friendly(error) }
  refresh()
  return {}
}

/** Permanently removes an item and its history. Archive is the gentler option. */
export async function deleteStockItem(itemId: string): Promise<Result> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }

  const { error } = await supabase.from('stock_items').delete().eq('id', itemId)
  if (error) return { error: friendly(error) }
  refresh()
  return {}
}

// ── Stock take ───────────────────────────────────────────────────────────

export async function applyStockTake(
  note: string,
  counts: { itemId: string; counted: string | number }[]
): Promise<Result & { counted?: number; changed?: number }> {
  const { supabase, userId, error: authError } = await requireStaff()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }

  const entries: { item_id: string; counted: number }[] = []
  for (const c of counts) {
    if (String(c.counted).trim() === '') continue
    const n = Number(String(c.counted).replace(/,/g, ''))
    if (!Number.isFinite(n) || n < 0) return { error: 'Counts must be numbers of zero or more.' }
    entries.push({ item_id: c.itemId, counted: Math.round(n * 100) / 100 })
  }
  if (entries.length === 0) return { error: 'Enter at least one count before applying the stock take.' }

  const { data, error } = await supabase.rpc('apply_stock_take', { p_note: note, p_counts: entries })
  if (error) return { error: friendly(error) }

  refresh()
  const take = data as { items_counted: number; items_changed: number } | null
  return { counted: take?.items_counted ?? entries.length, changed: take?.items_changed ?? 0 }
}

// ── History export ───────────────────────────────────────────────────────

const EXPORT_MAX = 20000

/**
 * Every movement matching the history page's type and date filters, not just
 * the rows loaded on screen. The text search is applied in the browser.
 */
export async function exportStockHistory(
  type: string,
  days: string
): Promise<Result & { rows?: StockMovementRow[]; truncated?: boolean }> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }

  const filters = parseHistoryFilters({ type, days })
  const now = requestTime()
  const { data, error } = await fetchAllRows<StockMovementRow>(
    (from, to) => stockHistoryQuery(supabase, filters, now).range(from, to),
    EXPORT_MAX + 1
  )
  if (error) return { error: friendly(error) }

  return {
    rows: data.slice(0, EXPORT_MAX).map(normaliseMovement),
    truncated: data.length > EXPORT_MAX,
  }
}

// ── Import ───────────────────────────────────────────────────────────────

export interface ImportRow {
  /** The row's number in the uploaded spreadsheet, for "Row N skipped" messages. */
  row?: number
  name: string
  sku?: string
  category?: string
  location?: string
  unit?: string
  quantity?: string
  min_quantity?: string
  unit_cost?: string
  supplier?: string
  description?: string
  notes?: string
}

export async function importStockItems(
  rows: ImportRow[]
): Promise<Result & { created?: number; skipped?: { row: number; reason: string }[] }> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }
  if (rows.length === 0) return { error: 'There are no rows to import.' }
  if (rows.length > 2000) return { error: 'Please import 2,000 rows or fewer at a time.' }

  const { data: existing, error: readError } = await fetchAllRows<{ sku: string | null }>(
    (from, to) => supabase.from('stock_items').select('sku').not('sku', 'is', null).order('id').range(from, to),
    Infinity
  )
  if (readError) return { error: friendly(readError) }
  const takenSkus = new Set(
    existing.map((r) => r.sku?.trim().toLowerCase()).filter(Boolean) as string[]
  )

  const categoryCache = new Map<string, string>()
  const locationCache = new Map<string, string>()
  const skipped: { row: number; reason: string }[] = []
  const toInsert: Record<string, unknown>[] = []
  const costs: { item_id: string; unit_cost: number }[] = []

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    // The browser sends each row's spreadsheet row number (blank rows count);
    // without one, assume a header row and no gaps.
    const rowNumber = Number.isInteger(row.row) && row.row! > 0 ? row.row! : i + 2
    const name = clean(row.name)
    if (!name) { skipped.push({ row: rowNumber, reason: 'No name' }); continue }

    const sku = clean(row.sku)
    if (sku && takenSkus.has(sku.toLowerCase())) {
      skipped.push({ row: rowNumber, reason: `Code "${sku}" already exists` })
      continue
    }

    const qty = parseAmount(row.quantity, 'Quantity')
    const min = parseAmount(row.min_quantity, 'Reorder level')
    const cost = parseAmount(row.unit_cost, 'Unit cost')
    const bad = qty.error || min.error || cost.error || unitError(clean(row.unit))
    if (bad) { skipped.push({ row: rowNumber, reason: bad }); continue }

    const category = await resolveLookup(supabase, 'stock_categories', row.category ?? null, categoryCache)
    if (category.error) return { error: category.error }
    const location = await resolveLookup(supabase, 'stock_locations', row.location ?? null, locationCache)
    if (location.error) return { error: location.error }

    if (sku) takenSkus.add(sku.toLowerCase())
    // The id is set here so each row's cost can be saved against it.
    const id = crypto.randomUUID()
    if (cost.value !== null) costs.push({ item_id: id, unit_cost: cost.value })
    toInsert.push({
      id,
      name,
      sku,
      description: clean(row.description),
      unit: clean(row.unit) ?? 'each',
      category_id: category.id,
      location_id: location.id,
      quantity: qty.value ?? 0,
      min_quantity: min.value,
      supplier: clean(row.supplier),
      notes: clean(row.notes),
      created_by: userId,
    })
  }

  if (toInsert.length === 0) return { created: 0, skipped }

  const { data: created, error } = await supabase
    .from('stock_items')
    .insert(toInsert)
    .select('id, quantity')
  if (error) return { error: friendly(error) }

  const openings = (created as { id: string; quantity: number | string }[])
    .filter((r) => Number(r.quantity) > 0)
    .map((r) => ({
      item_id: r.id,
      type: 'initial',
      change: Number(r.quantity),
      quantity_after: Number(r.quantity),
      note: 'Opening stock (imported)',
      created_by: userId,
    }))
  if (openings.length) {
    const { error: historyError } = await supabase.from('stock_movements').insert(openings)
    if (historyError) console.error('Could not record imported opening stock:', historyError.message)
  }
  if (costs.length) {
    const { error: costError } = await supabase.from('stock_item_costs').insert(costs)
    if (costError) return { error: `The items were imported, but their unit costs could not be saved: ${costError.message}` }
  }

  refresh()
  return { created: created.length, skipped }
}

// ── Categories & locations ───────────────────────────────────────────────

const LOOKUP_LABEL: Record<LookupTable, string> = {
  stock_categories: 'category',
  stock_locations: 'location',
}

export async function createLookup(table: LookupTable, name: string): Promise<Result> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }
  if (!(table in LOOKUP_LABEL)) return { error: 'Unknown list.' }

  const value = clean(name)
  if (!value) return { error: `Please enter a ${LOOKUP_LABEL[table]} name.` }

  const { error } = await supabase.from(table).insert({ name: value })
  if (error) return { error: friendly(error, LOOKUP_LABEL[table]) }
  refresh()
  return {}
}

export async function renameLookup(table: LookupTable, id: string, name: string): Promise<Result> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }
  if (!(table in LOOKUP_LABEL)) return { error: 'Unknown list.' }

  const value = clean(name)
  if (!value) return { error: `Please enter a ${LOOKUP_LABEL[table]} name.` }

  const { error } = await supabase.from(table).update({ name: value }).eq('id', id)
  if (error) return { error: friendly(error, LOOKUP_LABEL[table]) }
  refresh()
  return {}
}

/** Items in a deleted category / location are kept, just left without one. */
export async function deleteLookup(table: LookupTable, id: string): Promise<Result> {
  const { supabase, userId, error: authError } = await requireAdmin()
  if (authError || !userId) return { error: authError ?? 'Not authorised.' }
  if (!(table in LOOKUP_LABEL)) return { error: 'Unknown list.' }

  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) return { error: friendly(error, LOOKUP_LABEL[table]) }
  refresh()
  return {}
}
