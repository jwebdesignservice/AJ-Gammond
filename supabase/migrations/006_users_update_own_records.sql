-- Migration: let an operative update their OWN draft / rejected records.
--
-- Why: saving a draft is an INSERT (allowed), but submitting it later, saving
-- it again, or resubmitting after a rejection is an UPDATE from the browser.
-- There was no user UPDATE policy, so Postgres silently updated 0 rows: the
-- app redirected as if it worked, but the record stayed a draft.
--
-- WITH CHECK only allows the row to land on 'draft' or 'pending', so nobody
-- can approve their own work. Admin policies are unchanged.
--
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.

DROP POLICY IF EXISTS "Users can update own open site records" ON public.site_records;
CREATE POLICY "Users can update own open site records" ON public.site_records
  FOR UPDATE
  USING      (auth.uid() = user_id AND status IN ('draft', 'rejected', 'needs_review'))
  WITH CHECK (auth.uid() = user_id AND status IN ('draft', 'pending'));

DROP POLICY IF EXISTS "Users can update own open submissions" ON public.submissions;
CREATE POLICY "Users can update own open submissions" ON public.submissions
  FOR UPDATE
  USING      (auth.uid() = user_id AND status IN ('draft', 'rejected', 'needs_review'))
  WITH CHECK (auth.uid() = user_id AND status IN ('draft', 'pending'));

SELECT 'user update policies installed' AS result;
