/**
 * Shared holiday helpers.
 *
 * All dates are handled in LOCAL time and passed around as 'YYYY-MM-DD'
 * strings. Never use `new Date('2026-07-05')` — that parses as UTC and can
 * shift the day backwards for anyone behind GMT. Use parseISODate instead.
 */

/** Distinct colours assigned per employee for the calendar views. */
export const HOLIDAY_COLOURS = [
  '#1B4332', // brand green
  '#2563EB', // blue
  '#DC2626', // red
  '#D97706', // amber
  '#7C3AED', // violet
  '#DB2777', // pink
  '#0891B2', // cyan
  '#65A30D', // lime
  '#EA580C', // orange
  '#4F46E5', // indigo
]

/** Stable colour for a user — same person is always the same colour. */
export function colourForUser(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  return HOLIDAY_COLOURS[hash % HOLIDAY_COLOURS.length]
}

export function toISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Holiday is deducted in working days — Mon to Fri. */
export function isWorkingDay(d: Date): boolean {
  const day = d.getDay()
  return day !== 0 && day !== 6
}

/** Working days between two dates, inclusive. Mirrors the DB trigger. */
export function countWorkingDays(startISO: string, endISO: string): number {
  const end = parseISODate(endISO)
  const cur = parseISODate(startISO)
  let count = 0
  while (cur <= end) {
    if (isWorkingDay(cur)) count++
    cur.setDate(cur.getDate() + 1)
  }
  return count
}

/** Every date in a range, inclusive, as ISO strings. */
export function eachDate(startISO: string, endISO: string): string[] {
  const end = parseISODate(endISO)
  const cur = parseISODate(startISO)
  const out: string[] = []
  while (cur <= end) {
    out.push(toISODate(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

/**
 * Weeks (Monday first) covering a month. Cells outside the month are null so
 * the grid keeps its shape without leaking neighbouring days.
 */
export function buildMonthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7 // Monday = 0

  const cells: (Date | null)[] = Array(lead).fill(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d))
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'long' })
)

/**
 * Years offered in the calendar dropdowns: this year plus the next few, so
 * holidays can be booked well in advance. Always includes `include` so an
 * existing request never falls outside the list.
 */
export function yearOptions(include?: number): number[] {
  const now = new Date().getFullYear()
  const years = new Set<number>([now, now + 1, now + 2, now + 3])
  if (include) years.add(include)
  return [...years].sort((a, b) => a - b)
}

/** "5 Jul 2026" for a single day, "5 Jul to 9 Jul 2026" for a range. */
export function formatRange(startISO: string, endISO: string): string {
  const start = parseISODate(startISO)
  const end = parseISODate(endISO)
  const full: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
  if (startISO === endISO) return start.toLocaleDateString('en-GB', full)
  return `${start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${end.toLocaleDateString('en-GB', full)}`
}

/** "Wed 5 Aug" — compact enough for a summary cell. */
export function shortDay(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function formatDay(iso: string): string {
  return parseISODate(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Two inclusive ranges overlap if each starts on or before the other ends. */
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd
}

export function pluralDays(n: number): string {
  return `${n} ${n === 1 ? 'day' : 'days'}`
}
