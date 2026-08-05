-- Migration: add comment + photo/video columns to site records
-- (standing time / on-site issues notes and evidence uploads).
-- Run ONCE in the Supabase SQL Editor. Safe to run multiple times.

ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE public.site_records ADD COLUMN IF NOT EXISTS media_urls TEXT[] DEFAULT '{}';

SELECT 'site record comment + media_urls added' AS result;
