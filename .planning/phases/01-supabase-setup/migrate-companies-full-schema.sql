-- Migration: Full companies schema + social columns + tags
-- Generated: 2026-04-14
-- Adds all fields found in bioplastic-website markdown frontmatter

ALTER TABLE companies
  -- Social / contact
  ADD COLUMN IF NOT EXISTS linkedin_profile    TEXT,
  ADD COLUMN IF NOT EXISTS twitter_profile     TEXT,
  ADD COLUMN IF NOT EXISTS rss_feed            TEXT,

  -- Company identity
  ADD COLUMN IF NOT EXISTS status              TEXT,           -- Active / Inactive
  ADD COLUMN IF NOT EXISTS short_description   TEXT,           -- concise 1-2 sentence blurb
  ADD COLUMN IF NOT EXISTS founded             TEXT,           -- founding year (string, some have ranges)
  ADD COLUMN IF NOT EXISTS employees           TEXT,           -- "300+", "112,000" etc.
  ADD COLUMN IF NOT EXISTS publicly_listed     BOOLEAN,
  ADD COLUMN IF NOT EXISTS stock_ticker        TEXT,           -- e.g. "XETRA:BAS"
  ADD COLUMN IF NOT EXISTS parent_company      TEXT,
  ADD COLUMN IF NOT EXISTS ownership           TEXT,           -- private / public / subsidiary
  ADD COLUMN IF NOT EXISTS annual_turnover     TEXT,

  -- Materials & markets
  ADD COLUMN IF NOT EXISTS primary_materials   TEXT,           -- comma-separated material names
  ADD COLUMN IF NOT EXISTS market_segments     TEXT,           -- comma-separated segment names
  ADD COLUMN IF NOT EXISTS primary_focus       TEXT,
  ADD COLUMN IF NOT EXISTS production_capacity TEXT,

  -- Structured data
  ADD COLUMN IF NOT EXISTS production_facilities JSONB,        -- array of {location, materials}
  ADD COLUMN IF NOT EXISTS funding             JSONB,          -- funding rounds if present

  -- Taxonomy
  ADD COLUMN IF NOT EXISTS tags               TEXT[];          -- frontmatter tags
