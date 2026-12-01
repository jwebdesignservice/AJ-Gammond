import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

/**
 * For admin-only pages: sends anyone who is not signed in to the login page
 * and anyone who is not an admin back to their dashboard. RLS protects the
 * data as well; this keeps non-admins off the screens entirely.
 */
export async function requireAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') redirect('/dashboard')
  return { supabase, user }
}
