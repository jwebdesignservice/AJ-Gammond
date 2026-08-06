'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { HolidayStatus } from '@/lib/types'
import { countWorkingDays, rangesOverlap } from '@/lib/holidays'

type Result = { error?: string }

/** Confirms the caller is an admin. RLS enforces this too — this is for a clear message. */
async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, adminId: null, error: 'You are not signed in.' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    return { supabase, adminId: null, error: 'Only an administrator can do that.' }
  }
  return { supabase, adminId: user.id, error: null as string | null }
}

export async function reviewHolidayRequest(
  id: string,
  status: Extract<HolidayStatus, 'approved' | 'rejected'>,
  note: string
): Promise<Result> {
  const { supabase, adminId, error: authError } = await requireAdmin()
  if (authError || !adminId) return { error: authError ?? 'Not authorised.' }

  // A rejection without a reason leaves the employee guessing.
  if (status === 'rejected' && !note.trim()) {
    return { error: 'Please add a note explaining why this is being rejected.' }
  }

  // Snapshot the request as it stands, so the history entry records exactly
  // what was decided even if the employee later edits the dates.
  const { data: snapshot } = await supabase
    .from('holiday_requests')
    .select('user_id, start_date, end_date, days_count')
    .eq('id', id)
    .single()

  const { error } = await supabase
    .from('holiday_requests')
    .update({
      status,
      admin_note: note.trim() || null,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id)

  if (error) return { error: error.message }

  // Append-only history. A failure here must not undo the decision itself, so
  // it is recorded separately and only logged if it fails.
  if (snapshot) {
    const { error: historyError } = await supabase.from('holiday_decisions').insert({
      request_id: id,
      user_id: snapshot.user_id,
      admin_id: adminId,
      decision: status,
      note: note.trim() || null,
      start_date: snapshot.start_date,
      end_date: snapshot.end_date,
      days_count: snapshot.days_count,
    })
    if (historyError) console.error('Could not record holiday decision history:', historyError.message)
  }

  revalidatePath('/dashboard/admin/holidays')
  revalidatePath('/dashboard/holidays')
  return {}
}

/**
 * Book holiday on an employee's behalf. Goes straight in as approved, is
 * flagged so the employee can see their manager arranged it, and is written to
 * the permanent decision history like any other approval.
 */
export async function createHolidayForUser(
  userId: string,
  startISO: string,
  endISO: string,
  note: string
): Promise<Result> {
  const { supabase, adminId, error: authError } = await requireAdmin()
  if (authError || !adminId) return { error: authError ?? 'Not authorised.' }

  if (!userId) return { error: 'Please choose an employee.' }
  if (!startISO || !endISO) return { error: 'Please pick the dates.' }
  if (endISO < startISO) return { error: 'The end date cannot be before the start date.' }
  if (countWorkingDays(startISO, endISO) === 0) {
    return { error: 'That range only covers a weekend, so there are no working days to book.' }
  }

  // Don't double-book over something already in place for this person.
  const { data: existing } = await supabase
    .from('holiday_requests')
    .select('start_date, end_date')
    .eq('user_id', userId)
    .in('status', ['pending', 'approved'])

  const clash = (existing as { start_date: string; end_date: string }[] | null)?.some((r) =>
    rangesOverlap(startISO, endISO, r.start_date, r.end_date)
  )
  if (clash) return { error: 'That overlaps a holiday this employee already has.' }

  const { data: inserted, error } = await supabase
    .from('holiday_requests')
    .insert({
      user_id: userId,
      start_date: startISO,
      end_date: endISO,
      reason: note.trim() || null,
      status: 'approved',
      created_by_admin: true,
      admin_note: note.trim() || null,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .select('id, days_count')
    .single()

  if (error) return { error: error.message }

  if (inserted) {
    const { error: historyError } = await supabase.from('holiday_decisions').insert({
      request_id: inserted.id,
      user_id: userId,
      admin_id: adminId,
      decision: 'approved',
      note: note.trim() ? `Booked by manager: ${note.trim()}` : 'Booked by manager',
      start_date: startISO,
      end_date: endISO,
      days_count: inserted.days_count,
    })
    if (historyError) console.error('Could not record holiday decision history:', historyError.message)
  }

  revalidatePath('/dashboard/admin/holidays')
  revalidatePath('/dashboard/holidays')
  return {}
}

/**
 * Change the dates of a holiday that is already booked. The database trigger
 * recalculates the day count, so the employee's balance follows automatically.
 */
export async function updateHolidayDates(
  id: string,
  startISO: string,
  endISO: string
): Promise<Result> {
  const { supabase, adminId, error: authError } = await requireAdmin()
  if (authError || !adminId) return { error: authError ?? 'Not authorised.' }

  if (!startISO || !endISO) return { error: 'Please give both dates.' }
  if (endISO < startISO) return { error: 'The end date cannot be before the start date.' }
  if (countWorkingDays(startISO, endISO) === 0) {
    return { error: 'That range only covers a weekend, so there are no working days to book.' }
  }

  const { data: current } = await supabase
    .from('holiday_requests')
    .select('user_id')
    .eq('id', id)
    .single()

  if (!current) return { error: 'That holiday no longer exists.' }

  // Must not collide with the same person's other bookings.
  const { data: others } = await supabase
    .from('holiday_requests')
    .select('id, start_date, end_date')
    .eq('user_id', current.user_id)
    .in('status', ['pending', 'approved'])

  const clash = (others as { id: string; start_date: string; end_date: string }[] | null)?.some(
    (r) => r.id !== id && rangesOverlap(startISO, endISO, r.start_date, r.end_date)
  )
  if (clash) return { error: 'Those dates overlap another holiday for this employee.' }

  const { error } = await supabase
    .from('holiday_requests')
    .update({ start_date: startISO, end_date: endISO })
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/admin/holidays')
  revalidatePath('/dashboard/holidays')
  return {}
}

/**
 * Take a booked holiday back off an employee. Recorded as a rejection rather
 * than deleted, so the days return to their allowance and the history is kept.
 */
export async function cancelHoliday(id: string, note: string): Promise<Result> {
  const { supabase, adminId, error: authError } = await requireAdmin()
  if (authError || !adminId) return { error: authError ?? 'Not authorised.' }

  if (!note.trim()) {
    return { error: 'Please add a note so the employee knows why it was cancelled.' }
  }

  const { data: snapshot } = await supabase
    .from('holiday_requests')
    .select('user_id, start_date, end_date, days_count')
    .eq('id', id)
    .single()

  const { error } = await supabase
    .from('holiday_requests')
    .update({
      status: 'rejected',
      admin_note: note.trim(),
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id)

  if (error) return { error: error.message }

  if (snapshot) {
    const { error: historyError } = await supabase.from('holiday_decisions').insert({
      request_id: id,
      user_id: snapshot.user_id,
      admin_id: adminId,
      decision: 'rejected',
      note: `Cancelled by manager: ${note.trim()}`,
      start_date: snapshot.start_date,
      end_date: snapshot.end_date,
      days_count: snapshot.days_count,
    })
    if (historyError) console.error('Could not record holiday decision history:', historyError.message)
  }

  revalidatePath('/dashboard/admin/holidays')
  revalidatePath('/dashboard/holidays')
  return {}
}

/** Set an employee's yearly allowance in working days. */
export async function updateAllowance(userId: string, allowance: number): Promise<Result> {
  const { supabase, adminId, error: authError } = await requireAdmin()
  if (authError || !adminId) return { error: authError ?? 'Not authorised.' }

  if (!Number.isInteger(allowance) || allowance < 0 || allowance > 365) {
    return { error: 'Allowance must be a whole number between 0 and 365.' }
  }

  const { error } = await supabase
    .from('profiles')
    .update({ holiday_allowance: allowance })
    .eq('id', userId)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/admin/holidays')
  revalidatePath('/dashboard/holidays')
  return {}
}
