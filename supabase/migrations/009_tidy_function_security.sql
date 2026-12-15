-- 009: Tidy the function warnings from Supabase's security advisor.
--
-- Nothing changes for anyone using the app:
-- 1. Every function in public now has a fixed search_path.
-- 2. The admin-only RLS policies apply to signed-in users only. They never
--    matched anonymous requests anyway (is_admin() is false without a login),
--    and this means anon can lose EXECUTE on is_admin() without its reads
--    turning into "permission denied" errors.
-- 3. Functions nobody needs before signing in can no longer be called
--    anonymously through the API.
-- 4. ensure_profile runs as the caller. The "Users can insert own profile"
--    policy already allows that, and it can no longer create a profile for
--    someone else's account.
-- 5. handle_new_user can only run as the sign-up trigger on auth.users.
--
-- is_admin(), is_staff() and acknowledge_holiday() stay callable by signed-in
-- users on purpose: the RLS policies and the holiday page need them, so the
-- advisor will keep listing those three as "callable by signed-in users".

-- 1. Fixed search_path
alter function public.ensure_profile(uuid, text, text) set search_path = public;
alter function public.is_admin() set search_path = public;
alter function public.handle_new_user() set search_path = public;
alter function public.set_holiday_days_count() set search_path = public;
alter function public.acknowledge_holiday(uuid) set search_path = public;
alter function public.in_stock_movement() set search_path = public;

-- 2. Admin-only policies: signed-in users only
alter policy "Admins can record holiday decisions" on public.holiday_decisions to authenticated;
alter policy "Admins can view all holiday decisions" on public.holiday_decisions to authenticated;
alter policy "Admins can create holiday requests" on public.holiday_requests to authenticated;
alter policy "Admins can update all holiday requests" on public.holiday_requests to authenticated;
alter policy "Admins can view all holiday requests" on public.holiday_requests to authenticated;
alter policy "Admins can update all profiles" on public.profiles to authenticated;
alter policy "Admins can view all profiles" on public.profiles to authenticated;
alter policy "Admins can update all site records" on public.site_records to authenticated;
alter policy "Admins can view all site records" on public.site_records to authenticated;
alter policy "Admins manage stock categories" on public.stock_categories to authenticated;
alter policy "Admins manage stock costs" on public.stock_item_costs to authenticated;
alter policy "Admins manage stock items" on public.stock_items to authenticated;
alter policy "Admins manage stock locations" on public.stock_locations to authenticated;
alter policy "Admins add stock movements" on public.stock_movements to authenticated;
alter policy "Admins view stock movements" on public.stock_movements to authenticated;
alter policy "Admins manage stock takes" on public.stock_takes to authenticated;
alter policy "Admins can create notes" on public.submission_notes to authenticated;
alter policy "Admins can view all notes" on public.submission_notes to authenticated;
alter policy "Admins can update all submissions" on public.submissions to authenticated;
alter policy "Admins can view all submissions" on public.submissions to authenticated;

-- 3. No anonymous calls
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.acknowledge_holiday(uuid) from public, anon;
revoke execute on function public.ensure_profile(uuid, text, text) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.acknowledge_holiday(uuid) to authenticated;
grant execute on function public.ensure_profile(uuid, text, text) to authenticated;

-- 4. ensure_profile runs as the caller
alter function public.ensure_profile(uuid, text, text) security invoker;

-- 5. handle_new_user: sign-up trigger only
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;
