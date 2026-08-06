-- Migration: Holiday planner (employee requests + admin approval)
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.

-- ── Allowance per employee ─────────────────────────────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS holiday_allowance INT NOT NULL DEFAULT 28;

-- ── Requests ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.holiday_requests (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     UUID REFERENCES public.profiles ON DELETE CASCADE NOT NULL,
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  days_count  INT  NOT NULL DEFAULT 0,
  reason      TEXT,
  status      TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note  TEXT,
  reviewed_by UUID REFERENCES public.profiles,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT holiday_requests_dates_ordered CHECK (end_date >= start_date)
);

-- days_count is derived, never trusted from the client. Counts working days
-- (Mon-Fri) in the range. Change `< 6` to `< 7` to also count Saturdays.
CREATE OR REPLACE FUNCTION public.set_holiday_days_count()
RETURNS TRIGGER AS $$
BEGIN
  NEW.days_count := (
    SELECT COUNT(*)
    FROM generate_series(NEW.start_date, NEW.end_date, INTERVAL '1 day') AS d
    WHERE EXTRACT(ISODOW FROM d) < 6
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS holiday_requests_set_days ON public.holiday_requests;
CREATE TRIGGER holiday_requests_set_days
  BEFORE INSERT OR UPDATE OF start_date, end_date ON public.holiday_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_holiday_days_count();

-- ── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.holiday_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own holiday requests"    ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can create own holiday requests"  ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can update own open requests"     ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can delete own unapproved requests" ON public.holiday_requests;
DROP POLICY IF EXISTS "Admins can view all holiday requests"   ON public.holiday_requests;
DROP POLICY IF EXISTS "Admins can update all holiday requests" ON public.holiday_requests;

CREATE POLICY "Users can view own holiday requests" ON public.holiday_requests
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own holiday requests" ON public.holiday_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- A user may edit their own pending/rejected requests, but the row must land
-- back on 'pending' — this is what stops anyone approving their own holiday.
CREATE POLICY "Users can update own open requests" ON public.holiday_requests
  FOR UPDATE
  USING      (auth.uid() = user_id AND status IN ('pending', 'rejected'))
  WITH CHECK (auth.uid() = user_id AND status = 'pending');

CREATE POLICY "Users can delete own unapproved requests" ON public.holiday_requests
  FOR DELETE USING (auth.uid() = user_id AND status <> 'approved');

CREATE POLICY "Admins can view all holiday requests" ON public.holiday_requests
  FOR SELECT USING (public.is_admin());

CREATE POLICY "Admins can update all holiday requests" ON public.holiday_requests
  FOR UPDATE USING (public.is_admin());

-- Admins need to set each employee's allowance.
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles
  FOR UPDATE USING (public.is_admin());

-- ── Indexes ────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS holiday_requests_user_id_idx    ON public.holiday_requests(user_id);
CREATE INDEX IF NOT EXISTS holiday_requests_status_idx     ON public.holiday_requests(status);
CREATE INDEX IF NOT EXISTS holiday_requests_start_date_idx ON public.holiday_requests(start_date);

SELECT 'holiday planner installed' AS result;
