-- Migration: permanent record of every holiday decision.
--
-- Why: "edit & resubmit" updates the original request row, so a rejection used
-- to be wiped the moment the employee resubmitted. Each decision is now stored
-- as its own immutable row with a snapshot of the dates it applied to, so the
-- history survives resubmissions, date changes, and withdrawn requests.
--
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.

CREATE TABLE IF NOT EXISTS public.holiday_decisions (
  id         UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  -- Kept as SET NULL so the history outlives a deleted request.
  request_id UUID REFERENCES public.holiday_requests(id) ON DELETE SET NULL,
  user_id    UUID REFERENCES public.profiles ON DELETE CASCADE NOT NULL,
  admin_id   UUID REFERENCES public.profiles,
  decision   TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  note       TEXT,
  -- Snapshot of what was actually decided, immune to later edits.
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  days_count INT  NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.holiday_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own holiday decisions" ON public.holiday_decisions;
DROP POLICY IF EXISTS "Admins can view all holiday decisions" ON public.holiday_decisions;
DROP POLICY IF EXISTS "Admins can record holiday decisions"  ON public.holiday_decisions;

CREATE POLICY "Users can view own holiday decisions" ON public.holiday_decisions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all holiday decisions" ON public.holiday_decisions
  FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can record holiday decisions" ON public.holiday_decisions
  FOR INSERT WITH CHECK (public.is_admin());

-- Deliberately no UPDATE or DELETE policy: history is append-only.

CREATE INDEX IF NOT EXISTS holiday_decisions_user_id_idx    ON public.holiday_decisions(user_id);
CREATE INDEX IF NOT EXISTS holiday_decisions_request_id_idx ON public.holiday_decisions(request_id);
CREATE INDEX IF NOT EXISTS holiday_decisions_created_at_idx ON public.holiday_decisions(created_at DESC);

SELECT 'holiday decision history installed' AS result;
