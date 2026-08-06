'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { countWorkingDays, rangesOverlap, toISODate } from '@/lib/holidays'
import { HolidayRequest } from '@/lib/types'

type Result = { error?: string }

/**
 * Shared checks for a requested range. The database recomputes days_count via
 * trigger, so these are for friendly messaging rather than data integrity.
 * `ignoreId` lets a request be edited without clashing with itself.
 */
async function validateRange(
  startISO: string,
  endISO: string,
  userId: string,
  ignoreId?: string
): Promise<string | null> {
  if (!startISO || !endISO) return 'Please pick your dates.'
  if (endISO < startISO) return 'The end date cannot be before the start date.'

  const today = toISODate(new Date())
  if (startISO < today) return 'You cannot request dates in the past.'

  if (countWorkingDays(startISO, endISO) === 0) {
    return 'That range only covers a weekend, so there are no working days to book.'
  }

  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('holiday_requests')
    .select('id, start_date, end_date, status')
    .eq('user_id', userId)
    .in('status', ['pending', 'approved'])

  const clash = (existing as HolidayRequest[] | null)?.find(
    (r) => r.id !== ignoreId && rangesOverlap(startISO, endISO, r.start_date, r.end_date)
  )
  if (clash) return 'Those dates overlap a request you have already made.'

  return null
}

export async function createHolidayRequest(
  startISO: string,
  endISO: string,
  reason: string
): Promise<Result> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }

  const invalid = await validateRange(startISO, endISO, user.id)
  if (invalid) return { error: invalid }

  const { error } = await supabase.from('holiday_requests').insert({
    user_id: user.id,
    start_date: startISO,
    end_date: endISO,
    reason: reason.trim() || null,
    status: 'pending',
  })

  if (error) return { error: error.message }

  revalidatePath('/dashboard/holidays')
  revalidatePath('/dashboard/admin/holidays')
  return {}
}

/** Edit and resubmit — used after a rejection, or to amend a pending request. */
export async function updateHolidayRequest(
  id: string,
  startISO: string,
  endISO: string,
  reason: string
): Promise<Result> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }

  const invalid = await validateRange(startISO, endISO, user.id, id)
  if (invalid) return { error: invalid }

  const { error } = await supabase
    .from('holiday_requests')
    .update({
      start_date: startISO,
      end_date: endISO,
      reason: reason.trim() || null,
      // Back to pending for a fresh review, and clear the old rejection note
      // so the employee isn't left looking at stale feedback.
      status: 'pending',
      admin_note: null,
      reviewed_by: null,
      reviewed_at: null,
    })
    .eq('id', id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/holidays')
  revalidatePath('/dashboard/admin/holidays')
  return {}
}

/**
 * Mark a manager-booked holiday as seen. Uses a SECURITY DEFINER function
 * because the employee UPDATE policy forces rows back to 'pending', which would
 * otherwise make an approved holiday impossible to dismiss.
 */
export async function acknowledgeHoliday(id: string): Promise<Result> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }

  const { error } = await supabase.rpc('acknowledge_holiday', { p_id: id })
  if (error) return { error: error.message }

  revalidatePath('/dashboard/holidays')
  return {}
}

/** Withdraw a request the admin has not approved. */
export async function deleteHolidayRequest(id: string): Promise<Result> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }

  const { error } = await supabase.from('holiday_requests').delete().eq('id', id)
  if (error) return { error: error.message }

  revalidatePath('/dashboard/holidays')
  revalidatePath('/dashboard/admin/holidays')
  return {}
}
