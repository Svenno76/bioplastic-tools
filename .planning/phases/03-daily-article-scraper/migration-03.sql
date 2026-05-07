-- Phase 3 Migration — Daily Article Scraper
-- Created: 2026-05-07
-- Idempotent: safe to re-run. Each ALTER uses IF NOT EXISTS pattern via DO block.
--
-- Per 03-RESEARCH.md (HIGH confidence): the existing news table already contains
-- every column Phase 3 needs. created_at serves as scraped_at. change_status='new'
-- is the Phase 4 trigger (no `processed` boolean required).
--
-- This file is a safety-net + documentation. On a clean schema (already migrated
-- in Phase 1) it is a no-op. On a divergent schema it adds the missing pieces.

DO $$
BEGIN
  -- Defensive: ensure change_status column exists with the expected default + check
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'news' AND column_name = 'change_status'
  ) THEN
    ALTER TABLE news ADD COLUMN change_status TEXT DEFAULT 'new'
      CHECK (change_status IN ('new', 'updated', 'unchanged'));
  END IF;

  -- Defensive: ensure source_url present (Phase 3 stores company news_page_url here)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'news' AND column_name = 'source_url'
  ) THEN
    ALTER TABLE news ADD COLUMN source_url TEXT;
  END IF;

  -- Defensive: ensure source_name present (Phase 3 stores company.name here)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'news' AND column_name = 'source_name'
  ) THEN
    ALTER TABLE news ADD COLUMN source_name TEXT;
  END IF;

  -- Defensive: ensure company TEXT[] present
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'news' AND column_name = 'company'
  ) THEN
    ALTER TABLE news ADD COLUMN company TEXT[];
  END IF;
END $$;

-- Defensive: ensure indexes exist on the columns Phase 3 reads/writes
CREATE INDEX IF NOT EXISTS idx_news_url ON news(url);
CREATE INDEX IF NOT EXISTS idx_news_change_status ON news(change_status);
CREATE INDEX IF NOT EXISTS idx_news_created_at ON news(created_at DESC);

-- Phase 3 contract notes (NOT executed):
--   * INSERT: do NOT set change_status — DB default ('new') triggers Phase 4.
--   * Dedup: rely on UNIQUE(url) + ON CONFLICT (url) DO NOTHING (Supabase upsert with ignoreDuplicates: true).
--   * Old articles on first run: explicitly SET change_status = 'unchanged' for items
--     older than 14 days to prevent Phase 4 backfilling history.
