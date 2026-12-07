/**
 * Dates for list filters, worked out in UK time.
 *
 * The lists are drawn on the server (which runs in UTC) and then again in the
 * browser, so dates must come out the same in both places. Pinning everything
 * to Europe/London does that, and also shows the times the team expects in
 * British Summer Time.
 */
const LONDON = 'Europe/London'

const wallClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: LONDON,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
})

/** How far UK time is ahead of UTC at a moment (0 or 1 hour, in ms). */
function londonOffset(ms: number) {
  const parts = Object.fromEntries(wallClock.formatToParts(ms).map((p) => [p.type, Number(p.value)]))
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
  return asUtc - Math.floor(ms / 1000) * 1000
}

/** The moment a UK calendar day starts. Day numbers may overflow (e.g. 0 or -5). */
function londonDayStart(year: number, month: number, day: number) {
  // UK clocks change at 01:00 UTC, so the offset at UTC midnight is the
  // offset at UK midnight too.
  const utcMidnight = Date.UTC(year, month, day)
  return utcMidnight - londonOffset(utcMidnight)
}

export type DateRange = 'all' | 'today' | 'week' | '7d' | 'month' | '30d'

export const DATE_RANGE_LABELS: Record<DateRange, string> = {
  all: 'All time',
  today: 'Today',
  week: 'This week',
  '7d': 'Last 7 days',
  month: 'This month',
  '30d': 'Last 30 days',
}

/** Earliest moment (ms) inside a range, or null for "all time". */
export function rangeStart(range: DateRange, now: number): number | null {
  if (range === 'all') return null
  const uk = new Date(now + londonOffset(now))
  const y = uk.getUTCFullYear()
  const m = uk.getUTCMonth()
  const d = uk.getUTCDate()
  switch (range) {
    case 'today': return londonDayStart(y, m, d)
    case 'week': return londonDayStart(y, m, d - ((uk.getUTCDay() + 6) % 7)) // back to Monday
    case '7d': return londonDayStart(y, m, d - 6)
    case 'month': return londonDayStart(y, m, 1)
    case '30d': return londonDayStart(y, m, d - 29)
  }
}

/** Reads a range from the address bar; anything unrecognised means "all time". */
export function parseDateRange(raw: string | null | undefined, allowed: readonly DateRange[]): DateRange {
  return allowed.find((r) => r === raw) ?? 'all'
}

/** Formats a timestamp in UK time, e.g. formatUK(iso, { day: 'numeric', month: 'short' }). */
export function formatUK(iso: string, options: Intl.DateTimeFormatOptions) {
  return new Date(iso).toLocaleString('en-GB', { ...options, timeZone: LONDON })
}
