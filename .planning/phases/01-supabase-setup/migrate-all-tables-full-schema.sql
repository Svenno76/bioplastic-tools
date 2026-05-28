-- Migration: Full schema for news, blog_posts, events, market_studies, glossary_terms
-- Generated: 2026-04-14
-- Adds all fields found in bioplastic-website markdown frontmatter

-- ============================================================================
-- NEWS
-- ============================================================================
ALTER TABLE news
  ADD COLUMN IF NOT EXISTS tags          TEXT[],
  ADD COLUMN IF NOT EXISTS category      TEXT,       -- e.g. "Investment & Funding"
  ADD COLUMN IF NOT EXISTS company       TEXT[],     -- companies mentioned
  ADD COLUMN IF NOT EXISTS company_type  TEXT,       -- e.g. "Bioplastic Producer"
  ADD COLUMN IF NOT EXISTS source_name   TEXT;       -- e.g. "openPR.com" (vs source_url which is the link)

-- ============================================================================
-- BLOG_POSTS
-- ============================================================================
ALTER TABLE blog_posts
  ADD COLUMN IF NOT EXISTS tags           TEXT[],
  ADD COLUMN IF NOT EXISTS categories     TEXT[],
  ADD COLUMN IF NOT EXISTS keywords       TEXT[],
  ADD COLUMN IF NOT EXISTS featured_image TEXT,
  ADD COLUMN IF NOT EXISTS image_type     TEXT;       -- e.g. "hero"

-- ============================================================================
-- EVENTS
-- ============================================================================
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS event_type        TEXT,   -- e.g. "Conference"
  ADD COLUMN IF NOT EXISTS region            TEXT,   -- e.g. "North America"
  ADD COLUMN IF NOT EXISTS short_description TEXT,
  ADD COLUMN IF NOT EXISTS external_website  TEXT;   -- event's own website (vs url = portal page)

-- ============================================================================
-- MARKET_STUDIES
-- ============================================================================
ALTER TABLE market_studies
  ADD COLUMN IF NOT EXISTS study_type   TEXT,         -- e.g. "Market Analysis"
  ADD COLUMN IF NOT EXISTS year         INT,
  ADD COLUMN IF NOT EXISTS topics       TEXT[],
  ADD COLUMN IF NOT EXISTS external_url TEXT,
  ADD COLUMN IF NOT EXISTS price        TEXT,
  ADD COLUMN IF NOT EXISTS affiliate    BOOLEAN;

-- ============================================================================
-- GLOSSARY_TERMS
-- ============================================================================
ALTER TABLE glossary_terms
  ADD COLUMN IF NOT EXISTS term_type       TEXT,      -- e.g. "term", "concept", "standard"
  ADD COLUMN IF NOT EXISTS aka             TEXT[],    -- also known as
  ADD COLUMN IF NOT EXISTS standards       TEXT[],    -- related standards
  ADD COLUMN IF NOT EXISTS major_producers TEXT[],
  ADD COLUMN IF NOT EXISTS applications    TEXT[];
