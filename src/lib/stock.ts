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
  /** Admins only: kept in stock_item_costs, which operatives cannot read. Always null for them. */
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

/**
 * The stock counter has two views of the same stock:
 * - STOCK_BASE, the staff view everyone sees (no costs, values or admin tools),
 *   which admins also use from the shared side of the menu;
 * - ADMIN_STOCK_BASE, the full admin view in the admin panel.
 */
export const STOCK_BASE = '/dashboard/stock'
export const ADMIN_STOCK_BASE = '/dashboard/admin/stock'

const ITEM_COLUMNS =
  'id, name, sku, description, category_id, location_id, unit, quantity, min_quantity, ' +
  'supplier, notes, archived, created_by, created_at, updated_at'

/**
 * Columns to read for stock items. Admins also get the unit cost, from the
 * admin-only stock_item_costs table; operatives never ask for it.
 */
export function stockItemColumns(isAdmin: boolean) {
  return isAdmin ? `${ITEM_COLUMNS}, cost:stock_item_costs(unit_cost)` : ITEM_COLUMNS
}

/** Postgres numeric can arrive as a string; normalise everything to numbers. */
export function normaliseItem(row: Record<string, unknown>): StockItem {
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
  // The joined cost comes back as one object (or a one-item list on older APIs).
  const joined = Array.isArray(row.cost) ? row.cost[0] : row.cost
  const { cost: _cost, ...rest } = row
  void _cost
  return {
    ...(rest as unknown as StockItem),
    quantity: Number(row.quantity ?? 0),
    min_quantity: num(row.min_quantity),
    unit_cost: num((joined as { unit_cost?: unknown } | null | undefined)?.unit_cost),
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

/**
 * Supabase's API returns at most 1,000 rows per request, so anything that can
 * grow past that is read in pages of 1,000. `page(from, to)` must order by a
 * unique column last (e.g. `.order('id')`), otherwise rows sharing a sort value,
 * such as every movement from one stock take, can repeat or go missing
 * between pages. Reads at most `max` rows.
 */
const API_PAGE = 1000

export async function fetchAllRows<T = Record<string, unknown>>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>,
  max = 20000
): Promise<{ data: T[]; error: { code?: string; message: string } | null }> {
  const rows: T[] = []
  while (rows.length < max) {
    const want = Math.min(API_PAGE, max - rows.length)
    const { data, error } = await page(rows.length, rows.length + want - 1)
    if (error) return { data: rows, error }
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < want) break
  }
  return { data: rows, error: null }
}

/** Live items at or below their reorder level (including out of stock). */
export async function countLowStock(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from('stock_items')
      .select('quantity, min_quantity')
      .eq('archived', false)
      .order('id')
      .range(from, to)
  )
  if (error) return 0
  return data
    .map((row) => normaliseItem(row))
    .filter((item) => item.min_quantity !== null && stockStatus(item) !== 'ok').length
}

// ── History filters (shared by the history page and its export) ──────────

export const HISTORY_RANGES = [
  { value: '', label: 'Any time', days: null },
  { value: '7', label: 'Last 7 days', days: 7 },
  { value: '30', label: 'Last 30 days', days: 30 },
  { value: '90', label: 'Last 90 days', days: 90 },
] as const

export interface HistoryFilters {
  type: StockMovementType | null
  days: number | null
}

/** Reads ?type= and ?days= safely; anything unrecognised means "all". */
export function parseHistoryFilters(raw: { type?: string | null; days?: string | null }): HistoryFilters {
  const type = raw.type && Object.hasOwn(MOVEMENT_LABELS, raw.type) ? (raw.type as StockMovementType) : null
  const range = HISTORY_RANGES.find((r) => r.days !== null && r.value === raw.days)
  return { type, days: range?.days ?? null }
}

/** Newest first, filtered on the server so paging and export see every matching row. */
export function stockHistoryQuery(supabase: SupabaseClient, filters: HistoryFilters, now: number) {
  let query = supabase
    .from('stock_movements')
    .select('*, item:item_id (id, name, unit, sku), person:created_by (name, email)')
  if (filters.type) query = query.eq('type', filters.type)
  if (filters.days) query = query.gte('created_at', new Date(windowStart(filters.days, now)).toISOString())
  return query.order('created_at', { ascending: false }).order('id', { ascending: false })
}

/** Text search over a history row, used on screen and for export. */
export function movementMatches(m: StockMovementRow, search: string) {
  const q = search.trim().toLowerCase()
  if (!q) return true
  return [m.item?.name, m.item?.sku, m.note, m.reference, m.person?.name, m.person?.email]
    .some((f) => f?.toLowerCase().includes(q))
}

// ── CSV ──────────────────────────────────────────────────────────────────

/** Quote a value for CSV: always wrapped, with inner quotes doubled. */
export function csvCell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

/**
 * Saves rows as a CSV download (browser only). The leading BOM makes Excel
 * read it as UTF-8, so £, – and accents survive. The link is released a
 * moment later because Safari fails the download if it is released at once.
 */
export function downloadCsv(filename: string, rows: unknown[][]) {
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Reads an uploaded CSV. Excel's plain "CSV (Comma delimited)" is saved in
 * the Windows character set rather than UTF-8, so if the file is not valid
 * UTF-8 it is read as Windows-1252 instead (otherwise £ turns into �).
 */
export async function readCsvFile(file: Blob) {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export interface CsvRecord {
  cells: string[]
  /** 1-based row number as a spreadsheet would show it, blank rows included. */
  row: number
}

/**
 * Minimal CSV parser (handles quoted fields, doubled quotes, commas and
 * newlines inside quotes). Returns the non-blank rows as trimmed cells, each
 * with its spreadsheet row number so messages can point at the right row.
 */
export function parseCsv(text: string): CsvRecord[] {
  const records: CsvRecord[] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  let rowNumber = 1
  const input = text.replace(/^﻿/, '')

  const endRow = () => {
    row.push(cell.trim())
    if (row.some((c) => c !== '')) records.push({ cells: row, row: rowNumber })
    row = []
    cell = ''
    rowNumber++
  }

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
      endRow()
      continue
    }
    cell += ch
  }
  endRow()
  return records
}
