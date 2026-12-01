import type { SupabaseClient } from '@supabase/supabase-js'

export type StockMovementType = 'initial' | 'in' | 'out' | 'adjust' | 'count'
export type StockStatus = 'ok' | 'low' | 'out'

export interface StockCategory {
  id: string
  name: string
  created_at: string
}

export interface StockLocation {
  id: string
  name: string
  created_at: string
}

export interface StockItem {
  id: string
  name: string
  sku: string | null
  description: string | null
  category_id: string | null
  location_id: string | null
  unit: string
  quantity: number
  min_quantity: number | null
  unit_cost: number | null
  supplier: string | null
  notes: string | null
  archived: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface StockMovement {
  id: string
  item_id: string
  type: StockMovementType
  change: number
  quantity_after: number
  note: string | null
  reference: string | null
  stock_take_id: string | null
  created_by: string | null
  created_at: string
}

/** A movement with the item and person attached, for history lists. */
export interface StockMovementRow extends StockMovement {
  item: { id: string; name: string; unit: string; sku: string | null } | null
  person: { name: string | null; email: string } | null
}

export interface StockTake {
  id: string
  note: string | null
  items_counted: number
  items_changed: number
  created_by: string | null
  created_at: string
  person?: { name: string | null; email: string } | null
}

/** Units offered in the item form. Any other unit can still be typed in. */
export const COMMON_UNITS = [
  'each', 'box', 'pack', 'pair', 'set', 'roll', 'bag', 'drum',
  'metre', 'litre', 'kg', 'tonne',
]

export const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  initial: 'Opening stock',
  in: 'Received',
  out: 'Used / issued',
  adjust: 'Adjustment',
  count: 'Stock take',
}

/** Postgres numeric can arrive as a string; normalise everything to numbers. */
export function normaliseItem(row: Record<string, unknown>): StockItem {
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
  return {
    ...(row as unknown as StockItem),
    quantity: Number(row.quantity ?? 0),
    min_quantity: num(row.min_quantity),
    unit_cost: num(row.unit_cost),
  }
}

export function normaliseMovement<T extends StockMovement>(row: T): T {
  return { ...row, change: Number(row.change), quantity_after: Number(row.quantity_after) }
}

export function stockStatus(item: Pick<StockItem, 'quantity' | 'min_quantity'>): StockStatus {
  if (item.quantity <= 0) return 'out'
  if (item.min_quantity !== null && item.quantity <= item.min_quantity) return 'low'
  return 'ok'
}

const qtyFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 })
const moneyFormat = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })

export function formatQty(n: number | null | undefined) {
  return n === null || n === undefined ? '—' : qtyFormat.format(n)
}

export function formatMoney(n: number | null | undefined) {
  return n === null || n === undefined ? '—' : moneyFormat.format(n)
}

/**
 * Start of a look-back window, for server pages. Kept out of component bodies
 * so render code stays free of direct clock reads.
 */
export function windowStart(days: number, now = Date.now()) {
  return now - days * 24 * 60 * 60 * 1000
}

/** Current time, read once per server request. */
export function requestTime() {
  return Date.now()
}

/** "+5" / "−3" for a change in stock. */
export function formatChange(n: number) {
  if (n > 0) return `+${qtyFormat.format(n)}`
  if (n < 0) return `−${qtyFormat.format(Math.abs(n))}`
  return '0'
}

/**
 * True when the stock tables have not been created yet (the migration has not
 * been run). Pages show a setup notice instead of an error in that case.
 */
export function isMissingStockTables(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /could not find the table|does not exist/i.test(error.message ?? '')
  )
}

/** Live items at or below their reorder level (including out of stock). */
export async function countLowStock(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase
    .from('stock_items')
    .select('quantity, min_quantity')
    .eq('archived', false)
  if (error || !data) return 0
  return data
    .map((row) => normaliseItem(row))
    .filter((item) => item.min_quantity !== null && stockStatus(item) !== 'ok').length
}

/** Quote a value for CSV: always wrapped, with inner quotes doubled. */
export function csvCell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * Minimal CSV parser (handles quoted fields, doubled quotes, commas and
 * newlines inside quotes). Returns rows of trimmed cells.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const input = text.replace(/^﻿/, '')

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++ } else { inQuotes = false }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') { inQuotes = true; continue }
    if (ch === ',') { row.push(cell.trim()); cell = ''; continue }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += ch
  }
  row.push(cell.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}
