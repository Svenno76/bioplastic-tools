-- Phase 2: News Page Discovery — Schema Migration
-- Adds 4 columns to the companies table per CONTEXT.md D-08 and D-10.
-- Idempotent: safe to re-run.
-- Run via: Supabase Dashboard → SQL Editor → paste → Run.

ALTER TABLE companies
ADD COLUMN IF NOT EXISTS news_page_url TEXT,
ADD COLUMN IF NOT EXISTS rss_feed_url TEXT,
ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
ADD COLUMN IF NOT EXISTS discovery_status TEXT DEFAULT 'pending';

-- Backfill: PostgreSQL DEFAULT only applies to NEW rows, not the existing 182.
-- This UPDATE sets discovery_status='pending' on every existing row that is still NULL.
UPDATE companies
SET discovery_status = 'pending'
WHERE discovery_status IS NULL;

-- Index for resumable runs (script filters WHERE discovery_status = 'pending').
CREATE INDEX IF NOT EXISTS idx_companies_discovery_status
  ON companies(discovery_status);

-- Verification queries (run after the above; optional but recommended).
-- 1. Confirm column existence:
--    SELECT column_name FROM information_schema.columns
--    WHERE table_name = 'companies'
--      AND column_name IN ('news_page_url','rss_feed_url','linkedin_url','discovery_status');
-- 2. Confirm backfill:
--    SELECT COUNT(*) FROM companies WHERE discovery_status = 'pending';
--    -- Expected: 182 (or current row count, all rows)
