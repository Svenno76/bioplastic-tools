-- Bioplasticsportal Content Tracker Schema
-- Created: 2026-04-01

-- ============================================================================
-- TABLE 1: NEWS
-- ============================================================================
CREATE TABLE IF NOT EXISTS news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published_at TIMESTAMPTZ,
  summary TEXT,
  full_content TEXT,
  source_url TEXT,
  source_name TEXT,
  category TEXT,
  company TEXT[],
  company_type TEXT,
  tags TEXT[],
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_news_url ON news(url);
CREATE INDEX IF NOT EXISTS idx_news_published_at ON news(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_created_at ON news(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_change_status ON news(change_status);

-- ============================================================================
-- TABLE 2: BLOG_POSTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS blog_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published_at TIMESTAMPTZ,
  author TEXT,
  summary TEXT,
  full_content TEXT,
  featured_image TEXT,
  image_type TEXT,
  tags TEXT[],
  categories TEXT[],
  keywords TEXT[],
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blog_posts_url ON blog_posts(url);
CREATE INDEX IF NOT EXISTS idx_blog_posts_published_at ON blog_posts(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_blog_posts_author ON blog_posts(author);
CREATE INDEX IF NOT EXISTS idx_blog_posts_created_at ON blog_posts(created_at DESC);

-- ============================================================================
-- TABLE 3: COMPANIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  description TEXT,
  short_description TEXT,
  industry TEXT,                          -- company_type from frontmatter
  headquarters_location TEXT,             -- headquarters from frontmatter
  status TEXT,                            -- Active / Inactive
  founded TEXT,
  employees TEXT,
  publicly_listed BOOLEAN,
  stock_ticker TEXT,
  parent_company TEXT,
  ownership TEXT,
  annual_turnover TEXT,
  primary_materials TEXT,
  market_segments TEXT,
  primary_focus TEXT,
  production_capacity TEXT,
  production_facilities JSONB,
  funding JSONB,
  linkedin_profile TEXT,
  twitter_profile TEXT,
  rss_feed TEXT,
  tags TEXT[],
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_companies_url ON companies(url);
CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(name);
CREATE INDEX IF NOT EXISTS idx_companies_industry ON companies(industry);
CREATE INDEX IF NOT EXISTS idx_companies_created_at ON companies(created_at DESC);

-- ============================================================================
-- TABLE 4: EVENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  event_date DATE,
  location TEXT,
  region TEXT,
  event_type TEXT,
  description TEXT,
  short_description TEXT,
  registration_url TEXT,
  external_website TEXT,
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_url ON events(url);
CREATE INDEX IF NOT EXISTS idx_events_event_date ON events(event_date ASC);
CREATE INDEX IF NOT EXISTS idx_events_location ON events(location);
CREATE INDEX IF NOT EXISTS idx_events_created_at ON events(created_at DESC);

-- ============================================================================
-- TABLE 5: MARKET_STUDIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS market_studies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  published_at TIMESTAMPTZ,
  publisher TEXT,
  year INT,
  study_type TEXT,
  summary TEXT,
  topics TEXT[],
  external_url TEXT,
  price TEXT,
  affiliate BOOLEAN,
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_market_studies_url ON market_studies(url);
CREATE INDEX IF NOT EXISTS idx_market_studies_published_at ON market_studies(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_market_studies_publisher ON market_studies(publisher);
CREATE INDEX IF NOT EXISTS idx_market_studies_created_at ON market_studies(created_at DESC);

-- ============================================================================
-- TABLE 6: GLOSSARY_TERMS
-- ============================================================================
CREATE TABLE IF NOT EXISTS glossary_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  term TEXT NOT NULL UNIQUE,
  term_type TEXT,
  definition TEXT,
  related_terms TEXT[],
  aka TEXT[],
  standards TEXT[],
  major_producers TEXT[],
  applications TEXT[],
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glossary_terms_term ON glossary_terms(term);
CREATE INDEX IF NOT EXISTS idx_glossary_terms_created_at ON glossary_terms(created_at DESC);

-- ============================================================================
-- AUDIT/SYNC LOG TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete', 'sync_start', 'sync_end')),
  rows_affected INT,
  synced_at TIMESTAMPTZ DEFAULT now(),
  success BOOLEAN DEFAULT true,
  error_message TEXT,
  sync_duration_ms INT
);

CREATE INDEX IF NOT EXISTS idx_sync_log_table_name ON sync_log(table_name);
CREATE INDEX IF NOT EXISTS idx_sync_log_synced_at ON sync_log(synced_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_log_success ON sync_log(success);

-- ============================================================================
-- TRIGGERS FOR AUTOMATIC TIMESTAMP UPDATES
-- ============================================================================

CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_news_update_timestamp
BEFORE UPDATE ON news
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trigger_blog_posts_update_timestamp
BEFORE UPDATE ON blog_posts
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trigger_companies_update_timestamp
BEFORE UPDATE ON companies
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trigger_events_update_timestamp
BEFORE UPDATE ON events
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trigger_market_studies_update_timestamp
BEFORE UPDATE ON market_studies
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trigger_glossary_terms_update_timestamp
BEFORE UPDATE ON glossary_terms
FOR EACH ROW
EXECUTE FUNCTION update_timestamp();

-- ============================================================================
-- DONE
-- ============================================================================
-- Schema ready for scraper integration in Phase 2
