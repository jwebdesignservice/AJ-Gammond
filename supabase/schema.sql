-- AJ Gammond — Full Database Schema
-- Safe to run multiple times (uses IF NOT EXISTS, DROP IF EXISTS, OR REPLACE)
-- Run this in Supabase SQL Editor on a fresh project, or to restore after data loss.

-- ── Extensions ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Tables ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email      TEXT NOT NULL,
  name       TEXT,
  role       TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.submissions (
  id                 UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id            UUID REFERENCES public.profiles ON DELETE CASCADE NOT NULL,
  created_at         TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_review', 'draft')),
  form_data          JSONB NOT NULL,
  comment            TEXT,
  name               TEXT NOT NULL,
  signature          TEXT NOT NULL,
  onsite_signature   TEXT,
  onsite_signed_at   TIMESTAMPTZ,
  media_urls         TEXT[] DEFAULT '{}'
);
-- Backfill columns on existing installs
ALTER TABLE public.submissions  ADD COLUMN IF NOT EXISTS onsite_signature TEXT;
ALTER TABLE public.submissions  ADD COLUMN IF NOT EXISTS onsite_signed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.submission_notes (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  submission_id UUID REFERENCES public.submissions ON DELETE CASCADE NOT NULL,
  admin_id      UUID REFERENCES public.profiles NOT NULL,
  note          TEXT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.site_records (
  id                    UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id               UUID REFERENCES public.profiles ON DELETE CASCADE NOT NULL,
  created_at            TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  status                TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'needs_review', 'draft')),
  customer              TEXT NOT NULL,
  machine_type          TEXT NOT NULL,
  site_address          TEXT NOT NULL,
  machine_code          TEXT NOT NULL,
  dust_collector        TEXT,
  comment               TEXT,
  media_urls            TEXT[] DEFAULT '{}',
  rows                  JSONB NOT NULL DEFAULT '[]',
  materials             TEXT[] DEFAULT '{}',
  works_agreed_by       TEXT NOT NULL,
  capacity              TEXT,
  signed_in_presence_of TEXT,
  ajg_rep_signature     TEXT,
  onsite_signature      TEXT,
  onsite_signed_at      TIMESTAMPTZ
);
-- Backfill columns on existing installs
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS onsite_signature TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS onsite_signed_at TIMESTAMPTZ;
-- Name of the person signing + separate signature column, added alongside the
-- existing signed_in_presence_of (used for the NAME) and ajg_rep_signature
-- (still the signature image). The new "signature" column holds the actual
-- data URL for the presence-of signer; ajg_rep_name holds the printed name
-- for the AJG rep.
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS signed_in_presence_of_signature TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS ajg_rep_name TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS dust_collector TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS media_urls TEXT[] DEFAULT '{}';

-- Allow the 'draft' status on existing installs (save-as-draft / submit-later).
-- The inline CHECK above only applies to brand-new tables, so refresh the
-- constraint on tables that already exist.
ALTER TABLE public.submissions  DROP CONSTRAINT IF EXISTS submissions_status_check;
ALTER TABLE public.submissions  ADD  CONSTRAINT submissions_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'needs_review', 'draft'));
ALTER TABLE public.site_records DROP CONSTRAINT IF EXISTS site_records_status_check;
ALTER TABLE public.site_records ADD  CONSTRAINT site_records_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'needs_review', 'draft'));

CREATE TABLE IF NOT EXISTS public.site_record_notes (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  site_record_id  UUID REFERENCES public.site_records ON DELETE CASCADE NOT NULL,
  admin_id        UUID REFERENCES public.profiles NOT NULL,
  note            TEXT NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ── Enable RLS ──────────────────────────────────────────────────────────────
ALTER TABLE public.profiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_notes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_records        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_record_notes   ENABLE ROW LEVEL SECURITY;

-- ── Functions (must be defined BEFORE policies that reference them) ─────────

-- Admin check — SECURITY DEFINER so it runs as DB owner and bypasses RLS,
-- preventing infinite recursion when policies on profiles call this function.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Ensure profile exists — called on checklist submit to handle users created
-- before the signup trigger was in place.
CREATE OR REPLACE FUNCTION public.ensure_profile(
  p_id    UUID,
  p_email TEXT,
  p_name  TEXT
) RETURNS VOID AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role)
  VALUES (p_id, p_email, p_name, 'user')
  ON CONFLICT (id) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', ''),
    'user'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ── Policies: profiles ──────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own profile"    ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile"  ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles"  ON public.profiles;

CREATE POLICY "Users can view own profile"   ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (public.is_admin());

-- ── Policies: submissions ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own submissions"   ON public.submissions;
DROP POLICY IF EXISTS "Users can create submissions"     ON public.submissions;
DROP POLICY IF EXISTS "Admins can view all submissions"  ON public.submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON public.submissions;

CREATE POLICY "Users can view own submissions"    ON public.submissions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create submissions"      ON public.submissions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all submissions"   ON public.submissions FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update all submissions" ON public.submissions FOR UPDATE USING (public.is_admin());
-- Operatives may resubmit their own draft / rejected forms, but the row can
-- only land on 'draft' or 'pending' — nobody can approve their own work.
DROP POLICY IF EXISTS "Users can update own open submissions" ON public.submissions;
CREATE POLICY "Users can update own open submissions" ON public.submissions
  FOR UPDATE
  USING      (auth.uid() = user_id AND status IN ('draft', 'rejected', 'needs_review'))
  WITH CHECK (auth.uid() = user_id AND status IN ('draft', 'pending'));

-- ── Policies: submission_notes ──────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view notes on own submissions" ON public.submission_notes;
DROP POLICY IF EXISTS "Admins can view all notes"               ON public.submission_notes;
DROP POLICY IF EXISTS "Admins can create notes"                 ON public.submission_notes;

CREATE POLICY "Users can view notes on own submissions" ON public.submission_notes FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.submissions WHERE id = submission_id AND user_id = auth.uid()));
CREATE POLICY "Admins can view all notes" ON public.submission_notes FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can create notes"   ON public.submission_notes FOR INSERT WITH CHECK (public.is_admin());

-- ── Policies: site_record_notes ─────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view notes on own site records" ON public.site_record_notes;
DROP POLICY IF EXISTS "Admins can view all site record notes"    ON public.site_record_notes;
DROP POLICY IF EXISTS "Admins can create site record notes"      ON public.site_record_notes;

CREATE POLICY "Users can view notes on own site records" ON public.site_record_notes FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.site_records WHERE id = site_record_id AND user_id = auth.uid()));
CREATE POLICY "Admins can view all site record notes" ON public.site_record_notes FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can create site record notes"   ON public.site_record_notes FOR INSERT WITH CHECK (public.is_admin());

-- ── Policies: site_records ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can view own site records"   ON public.site_records;
DROP POLICY IF EXISTS "Users can create site records"     ON public.site_records;
DROP POLICY IF EXISTS "Admins can view all site records"  ON public.site_records;
DROP POLICY IF EXISTS "Admins can update all site records" ON public.site_records;

CREATE POLICY "Users can view own site records"    ON public.site_records FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create site records"      ON public.site_records FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all site records"   ON public.site_records FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update all site records" ON public.site_records FOR UPDATE USING (public.is_admin());
-- Same rule as submissions: drafts can be saved again and submitted, rejected
-- records can be resubmitted, but never self-approved.
DROP POLICY IF EXISTS "Users can update own open site records" ON public.site_records;
CREATE POLICY "Users can update own open site records" ON public.site_records
  FOR UPDATE
  USING      (auth.uid() = user_id AND status IN ('draft', 'rejected', 'needs_review'))
  WITH CHECK (auth.uid() = user_id AND status IN ('draft', 'pending'));

-- ── Storage bucket ──────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public)
VALUES ('submissions', 'submissions', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users can upload to own folder"  ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view submission files" ON storage.objects;

CREATE POLICY "Users can upload to own folder" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'submissions' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Anyone can view submission files" ON storage.objects FOR SELECT
  USING (bucket_id = 'submissions');

-- ── Indexes ─────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS submissions_user_id_idx          ON public.submissions(user_id);
CREATE INDEX IF NOT EXISTS submissions_status_idx           ON public.submissions(status);
CREATE INDEX IF NOT EXISTS submissions_created_at_idx       ON public.submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS submission_notes_submission_id_idx ON public.submission_notes(submission_id);
CREATE INDEX IF NOT EXISTS site_record_notes_record_id_idx   ON public.site_record_notes(site_record_id);
CREATE INDEX IF NOT EXISTS site_records_user_id_idx         ON public.site_records(user_id);
CREATE INDEX IF NOT EXISTS site_records_status_idx          ON public.site_records(status);
CREATE INDEX IF NOT EXISTS site_records_created_at_idx      ON public.site_records(created_at DESC);

-- ── Holiday planner ─────────────────────────────────────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS holiday_allowance INT NOT NULL DEFAULT 28;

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
  -- Set when an admin books the holiday on the employee's behalf.
  created_by_admin BOOLEAN NOT NULL DEFAULT false,
  -- Null until the employee has seen it; drives the "new" badge.
  acknowledged_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT holiday_requests_dates_ordered CHECK (end_date >= start_date)
);
ALTER TABLE public.holiday_requests ADD COLUMN IF NOT EXISTS created_by_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.holiday_requests ADD COLUMN IF NOT EXISTS acknowledged_at  TIMESTAMPTZ;

-- days_count is derived, never trusted from the client (working days, Mon-Fri).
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

ALTER TABLE public.holiday_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own holiday requests"      ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can create own holiday requests"    ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can update own open requests"       ON public.holiday_requests;
DROP POLICY IF EXISTS "Users can delete own unapproved requests" ON public.holiday_requests;
DROP POLICY IF EXISTS "Admins can view all holiday requests"     ON public.holiday_requests;
DROP POLICY IF EXISTS "Admins can update all holiday requests"   ON public.holiday_requests;

CREATE POLICY "Users can view own holiday requests" ON public.holiday_requests
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create own holiday requests" ON public.holiday_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id AND status = 'pending');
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
DROP POLICY IF EXISTS "Admins can create holiday requests" ON public.holiday_requests;
CREATE POLICY "Admins can create holiday requests" ON public.holiday_requests
  FOR INSERT WITH CHECK (public.is_admin());

-- Lets an employee dismiss the "booked for you" flag without the UPDATE policy
-- (which forces rows back to 'pending') getting in the way.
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

DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
CREATE POLICY "Admins can update all profiles" ON public.profiles
  FOR UPDATE USING (public.is_admin());

CREATE INDEX IF NOT EXISTS holiday_requests_user_id_idx    ON public.holiday_requests(user_id);
CREATE INDEX IF NOT EXISTS holiday_requests_status_idx     ON public.holiday_requests(status);
CREATE INDEX IF NOT EXISTS holiday_requests_start_date_idx ON public.holiday_requests(start_date);

-- Permanent, append-only record of every decision. "Edit & resubmit" reuses the
-- request row, so without this a rejection would vanish once the employee
-- resubmitted. Dates are snapshotted so history survives later edits.
CREATE TABLE IF NOT EXISTS public.holiday_decisions (
  id         UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  request_id UUID REFERENCES public.holiday_requests(id) ON DELETE SET NULL,
  user_id    UUID REFERENCES public.profiles ON DELETE CASCADE NOT NULL,
  admin_id   UUID REFERENCES public.profiles,
  decision   TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  note       TEXT,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  days_count INT  NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

ALTER TABLE public.holiday_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own holiday decisions"  ON public.holiday_decisions;
DROP POLICY IF EXISTS "Admins can view all holiday decisions" ON public.holiday_decisions;
DROP POLICY IF EXISTS "Admins can record holiday decisions"   ON public.holiday_decisions;

CREATE POLICY "Users can view own holiday decisions" ON public.holiday_decisions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all holiday decisions" ON public.holiday_decisions
  FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can record holiday decisions" ON public.holiday_decisions
  FOR INSERT WITH CHECK (public.is_admin());
-- No UPDATE or DELETE policy on purpose: history is append-only.

CREATE INDEX IF NOT EXISTS holiday_decisions_user_id_idx    ON public.holiday_decisions(user_id);
CREATE INDEX IF NOT EXISTS holiday_decisions_request_id_idx ON public.holiday_decisions(request_id);
CREATE INDEX IF NOT EXISTS holiday_decisions_created_at_idx ON public.holiday_decisions(created_at DESC);

-- ── Backfill profiles for any existing auth users ───────────────────────────
INSERT INTO public.profiles (id, email, name, role)
SELECT id, email, COALESCE(raw_user_meta_data->>'name', ''), 'user'
FROM auth.users
ON CONFLICT (id) DO NOTHING;

SELECT 'AJ Gammond schema applied successfully' AS status;
