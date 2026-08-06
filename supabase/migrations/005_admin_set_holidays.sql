-- Migration: let an admin book holiday on an employee's behalf, and let the
-- employee see (and dismiss) the fact it was booked for them.
--
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.

ALTER TABLE public.holiday_requests
  ADD COLUMN IF NOT EXISTS created_by_admin BOOLEAN NOT NULL DEFAULT false;

-- Null until the employee has seen it — this is what drives the "new" badge.
ALTER TABLE public.holiday_requests
  ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;

-- Admins may create a request for somebody else. The existing user policy only
-- allows inserting your own row, so this is additive.
DROP POLICY IF EXISTS "Admins can create holiday requests" ON public.holiday_requests;
CREATE POLICY "Admins can create holiday requests" ON public.holiday_requests
  FOR INSERT WITH CHECK (public.is_admin());

-- The employee's UPDATE policy deliberately forces rows back to 'pending', so
-- it cannot be used to dismiss an approved holiday. This function does that one
-- job safely: it only ever touches the caller's own row, and only the flag.
CREATE OR REPLACE FUNCTION public.acknowledge_holiday(p_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE public.holiday_requests
  SET acknowledged_at = NOW()
  WHERE id = p_id AND user_id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE ALL ON FUNCTION public.acknowledge_holiday(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.acknowledge_holiday(UUID) TO authenticated;

CREATE INDEX IF NOT EXISTS holiday_requests_unseen_idx
  ON public.holiday_requests(user_id) WHERE acknowledged_at IS NULL AND created_by_admin;

SELECT 'admin-set holidays installed' AS result;
