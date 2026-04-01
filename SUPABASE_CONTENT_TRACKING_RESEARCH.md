# Supabase Content Tracking Project: Research & Implementation Guide

This document provides production-ready guidance for building a content tracking system with Supabase and PostgreSQL.

---

## 1. Supabase Project Setup

### Account & Project Creation

1. Create a free account at [supabase.io](https://supabase.io)
2. Click "New Project" in the dashboard
3. Configure:
   - Project name
   - Database password (generate secure password)
   - Region (choose closest to your users)
   - Billing plan (Free tier includes 500 MB storage, sufficient for testing)

### Getting Connection Details

Connection details are available in your Supabase dashboard under **Settings → Database**:
- **Project URL**: `https://[project-id].supabase.co`
- **API Key**: Found under **Settings → API**
- **Direct Connection**: `postgresql://postgres:[password]@db.[project-id].supabase.co:5432/postgres`
- **Pooled Connection (Supavisor)**: `postgresql://postgres.[project-id]:[password]@aws-0-us-west-1.pooler.supabase.com:6543/postgres`

### Node.js Client Setup

Install dependencies:
```bash
npm install @supabase/supabase-js
```

Create a client file (`lib/supabase.js`):
```javascript
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

// For server-side operations, use service role key:
export const supabaseAdmin = createClient(
  supabaseUrl,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);
```

Environment variables (`.env.local`):
```
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

**Important**: The service role key is sensitive - use only in server-side code, never in client bundles.

### Node.js Version Support

Supabase officially supports Node.js versions in Active LTS or Maintenance status. As of 2026:
- Node.js 18+ is required (LTS versions: 18, 20, 22)
- Avoid EOL versions when selecting runtime environments

---

## 2. PostgreSQL Schema Best Practices for Content

### Normalization Strategy

For a content tracking system, aim for **Third Normal Form (3NF)** with selective denormalization:

**3NF Goals:**
- Each data element stored only once
- No transitive dependencies
- Reduces redundancy and update anomalies

**When to Denormalize:**
- Read-heavy workloads (search results, feeds)
- Complex aggregations (content counts, popularity scores)
- Use computed/materialized columns for frequently needed calculations

### Indexing Strategy

```sql
-- B-tree indexes (default) for equality and range queries
CREATE INDEX idx_content_url ON content(url);
CREATE INDEX idx_content_created_at ON content(created_at DESC);
CREATE INDEX idx_content_source_created ON content(source_id, created_at DESC);

-- Partial indexes (optimize space and speed)
CREATE INDEX idx_content_active ON content(id) WHERE is_deleted IS FALSE;

-- Multi-column indexes for common query patterns
CREATE INDEX idx_content_lookup ON content(source_id, url) WHERE is_deleted IS FALSE;

-- GIN indexes for full-text search
CREATE INDEX idx_content_search ON content USING GIN(search_vector);

-- BRIN indexes for time-series data (content events)
CREATE INDEX idx_events_timestamp ON content_events USING BRIN(created_at);
```

### Recommended Schema

```sql
-- Sources (news outlets, blogs, etc.)
CREATE TABLE sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  domain TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  category TEXT, -- 'news', 'blog', 'research', etc.
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Main content table
CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Content identification
  url TEXT NOT NULL,
  source_id UUID NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  
  -- Content data
  title TEXT NOT NULL,
  summary TEXT,
  full_text TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  
  -- Metadata
  content_type TEXT, -- 'news_article', 'blog_post', 'company_profile', etc.
  tags TEXT[] DEFAULT '{}', -- Array of tags
  language TEXT DEFAULT 'en',
  
  -- Search vectors
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(title, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(summary, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(full_text, '')), 'C')
  ) STORED,
  
  -- Tracking
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Soft delete
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  
  -- Deduplication
  CONSTRAINT unique_source_url UNIQUE (source_id, url)
);

-- Compound index for common queries
CREATE INDEX idx_content_lookup ON content(source_id, url, created_at DESC)
WHERE is_deleted IS FALSE;

-- FTS index
CREATE INDEX idx_content_search ON content USING GIN(search_vector);

-- Category queries
CREATE INDEX idx_content_type ON content(content_type, created_at DESC)
WHERE is_deleted IS FALSE;

-- Change tracking table
CREATE TABLE content_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL, -- 'created', 'updated', 'unchanged'
  old_data JSONB,
  new_data JSONB,
  changed_fields TEXT[], -- Array of field names that changed
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Events table (for analytics)
CREATE TABLE content_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL, -- 'viewed', 'clicked', 'shared'
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create BRIN index for time-series event data
CREATE INDEX idx_events_timestamp ON content_events USING BRIN(created_at);
```

---

## 3. Content Storage & Deduplication Design

### URL Field Strategy

```sql
-- Ensure URL uniqueness per source (prevents duplicates)
CREATE TABLE content (
  url TEXT NOT NULL,
  source_id UUID NOT NULL,
  
  -- Ensure exact URL uniqueness per source
  CONSTRAINT unique_source_url UNIQUE (source_id, url),
  
  -- Additional index for URL lookups across all sources
  FOREIGN KEY (source_id) REFERENCES sources(id)
);

-- Function to normalize URLs (remove trailing slashes, query params)
CREATE OR REPLACE FUNCTION normalize_url(raw_url TEXT)
RETURNS TEXT AS $$
BEGIN
  -- Remove fragment
  RETURN SUBSTRING(raw_url FROM 1 FOR POSITION('#' IN raw_url) - 1);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Or use a computed column for normalized comparison
CREATE TABLE content (
  url TEXT NOT NULL,
  url_normalized TEXT GENERATED ALWAYS AS (
    LOWER(regexp_replace(raw_url, '([?#].*)$', '', 'g'))
  ) STORED
);
```

### UUID Selection for Content IDs

Use **UUID v7 (time-ordered)** for content IDs - it's superior to v4 for database performance:

```javascript
// In Node.js, use uuid v7 library
import { v7 as uuidv7 } from 'uuid';

const contentId = uuidv7(); // Time-ordered, better for B-tree indexes

// Insert with Supabase
const { data, error } = await supabase
  .from('content')
  .insert({
    id: contentId,
    url: articleUrl,
    source_id: sourceId,
    title: articleTitle,
    full_text: articleContent,
    published_at: new Date(publishDate),
    content_type: 'news_article'
  })
  .select();
```

### Deduplication with URL Hash

For high-volume ingestion, use URL hashing to detect duplicates before INSERT:

```sql
-- Add hash column for efficient deduplication
CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL,
  url_hash BYTEA GENERATED ALWAYS AS (
    digest(LOWER(url), 'sha256')
  ) STORED,
  source_id UUID NOT NULL,
  
  CONSTRAINT unique_source_url_hash UNIQUE (source_id, url_hash)
);

-- Index for hash lookups
CREATE INDEX idx_content_url_hash ON content(source_id, url_hash);
```

Node.js deduplication logic:

```javascript
import crypto from 'crypto';
import { supabaseAdmin } from './lib/supabase';

async function ingestContent(articles) {
  const results = { created: 0, skipped: 0, errors: 0 };

  for (const article of articles) {
    try {
      // Check if URL already exists for this source
      const { data: existing } = await supabaseAdmin
        .from('content')
        .select('id')
        .eq('source_id', article.source_id)
        .eq('url', article.url)
        .limit(1)
        .single();

      if (existing) {
        results.skipped++;
        continue;
      }

      // Insert new content
      const { error } = await supabaseAdmin
        .from('content')
        .insert({
          source_id: article.source_id,
          url: article.url,
          title: article.title,
          full_text: article.content,
          published_at: article.publishedDate,
          content_type: article.type,
          created_at: new Date()
        });

      if (error) throw error;
      results.created++;
    } catch (err) {
      console.error(`Failed to ingest ${article.url}:`, err);
      results.errors++;
    }
  }

  return results;
}
```

---

## 4. Change Tracking Implementation

### Best Practices for Tracking New/Updated/Unchanged

**Core Pattern**: Use `created_at`, `updated_at`, and a change log table.

```sql
-- Add tracking columns to content table
CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- ... other columns ...
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Optional: track sync status
  last_checked_at TIMESTAMPTZ,
  change_status TEXT DEFAULT 'new' -- 'new', 'updated', 'unchanged'
);

-- Change tracking table
CREATE TABLE content_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  
  change_type TEXT NOT NULL, -- 'created', 'updated', 'unchanged'
  
  -- Store old and new values
  old_data JSONB,
  new_data JSONB,
  
  -- Track which fields changed
  changed_fields TEXT[] DEFAULT '{}',
  
  -- Metadata
  detected_at TIMESTAMPTZ DEFAULT NOW(),
  detection_source TEXT -- 'crawl', 'api', 'manual'
);

-- Trigger to update updated_at automatically
CREATE OR REPLACE FUNCTION update_content_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER content_update_timestamp
BEFORE UPDATE ON content
FOR EACH ROW
EXECUTE FUNCTION update_content_timestamp();
```

### Efficient Change Detection Logic

```javascript
async function detectContentChanges(sourceId, freshArticles) {
  const { data: existing } = await supabaseAdmin
    .from('content')
    .select('id, url, title, full_text, summary, updated_at')
    .eq('source_id', sourceId)
    .eq('is_deleted', false);

  const existingMap = new Map(existing.map(c => [c.url, c]));
  const results = { created: 0, updated: 0, unchanged: 0 };

  for (const article of freshArticles) {
    const old = existingMap.get(article.url);

    if (!old) {
      // New content
      const { error } = await supabaseAdmin
        .from('content')
        .insert({
          source_id: sourceId,
          url: article.url,
          title: article.title,
          full_text: article.content,
          summary: article.summary,
          published_at: article.publishedDate,
          created_at: new Date(),
          updated_at: new Date()
        });

      if (!error) {
        results.created++;
        // Log change
        await logChange(null, article, 'created');
      }
      continue;
    }

    // Check for updates
    const hasChanges =
      old.title !== article.title ||
      old.summary !== article.summary ||
      old.full_text !== article.content;

    if (hasChanges) {
      // Track what changed
      const changedFields = [];
      if (old.title !== article.title) changedFields.push('title');
      if (old.summary !== article.summary) changedFields.push('summary');
      if (old.full_text !== article.content) changedFields.push('full_text');

      // Update
      const { error } = await supabaseAdmin
        .from('content')
        .update({
          title: article.title,
          summary: article.summary,
          full_text: article.content,
          updated_at: new Date()
        })
        .eq('id', old.id);

      if (!error) {
        results.updated++;
        await logChange(old, article, 'updated', changedFields);
      }
    } else {
      results.unchanged++;
      // Still mark as checked
      await supabaseAdmin
        .from('content')
        .update({ last_checked_at: new Date() })
        .eq('id', old.id);
    }
  }

  return results;
}

async function logChange(oldData, newData, changeType, changedFields = []) {
  await supabaseAdmin.from('content_changes').insert({
    content_id: oldData?.id,
    change_type: changeType,
    old_data: oldData || null,
    new_data: newData || null,
    changed_fields: changedFields,
    detection_source: 'crawl'
  });
}
```

### Querying Change History

```javascript
// Get all changes for a specific content item
const { data: history } = await supabase
  .from('content_changes')
  .select('*')
  .eq('content_id', contentId)
  .order('detected_at', { ascending: false });

// Get content updated in last 24 hours
const { data: recent } = await supabase
  .from('content')
  .select('*')
  .gte('updated_at', new Date(Date.now() - 24 * 60 * 60 * 1000))
  .order('updated_at', { ascending: false });

// Get statistics on changes
const { data: stats } = await supabase
  .from('content_changes')
  .select('change_type, count(*)', { count: 'exact' })
  .group_by('change_type');
```

---

## 5. Full-Text Search Implementation

### FTS Setup with PostgreSQL

```sql
-- Create search vector column (generated)
CREATE TABLE content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  summary TEXT,
  full_text TEXT NOT NULL,
  
  -- Combined search vector with weights
  search_vector TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', COALESCE(title, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(summary, '')), 'B') ||
    setweight(to_tsvector('english', COALESCE(full_text, '')), 'C')
  ) STORED,
  
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create GIN index for fast FTS queries
CREATE INDEX idx_content_search ON content USING GIN(search_vector);

-- Partial index - only non-deleted content
CREATE INDEX idx_content_search_active ON content USING GIN(search_vector)
WHERE is_deleted IS FALSE;
```

### FTS Queries in Node.js

```javascript
async function searchContent(query, options = {}) {
  const {
    source_id = null,
    content_type = null,
    limit = 20,
    offset = 0
  } = options;

  // Convert search query to tsquery format
  // Simple query: single phrase
  // Advanced: use & (AND), | (OR), ! (NOT)
  const tsquery = query
    .split(/\s+/)
    .map(word => `${word}:*`)
    .join(' & ');

  let q = supabase
    .from('content')
    .select(
      `
      id, url, title, summary, source_id, created_at, updated_at,
      ts_rank(search_vector, plainto_tsquery('english', '${query}')) as rank
      `,
      { count: 'exact' }
    )
    .eq('is_deleted', false)
    .textSearch('search_vector', query, {
      type: 'websearch'
    })
    .order('rank', { ascending: false })
    .range(offset, offset + limit - 1);

  if (source_id) {
    q = q.eq('source_id', source_id);
  }

  if (content_type) {
    q = q.eq('content_type', content_type);
  }

  const { data, count, error } = await q;

  return { results: data || [], total: count, error };
}

// Usage
const { results, total } = await searchContent('climate change policy', {
  source_id: 'news-outlet-uuid',
  limit: 20
});
```

### Advanced FTS with Trigram Index

For fuzzy matching (typo tolerance):

```sql
-- Install required extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Create trigram index for fuzzy search
CREATE INDEX idx_content_title_trgm ON content USING GIST(title gist_trgm_ops);
CREATE INDEX idx_content_summary_trgm ON content USING GIST(summary gist_trgm_ops);

-- Query with similarity threshold
SELECT id, title, summary,
       similarity(title, 'search term') as sim
FROM content
WHERE title % 'search term'  -- fuzzy match operator
ORDER BY similarity(title, 'search term') DESC
LIMIT 10;
```

---

## 6. Supabase Auth & Security

### Environment Variable Management

Create a `.env.local` file (never commit this):

```bash
# Supabase connection
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# Database direct connection (non-pooled, for migrations)
DATABASE_URL=postgresql://postgres:your-password@db.your-project-id.supabase.co:5432/postgres

# Database pooled connection (for application)
DATABASE_POOL_URL=postgresql://postgres.your-project-id:your-password@aws-0-us-west-1.pooler.supabase.com:6543/postgres
```

Add to `.gitignore`:

```
.env.local
.env.*.local
.env
```

### Connection Pooling Strategy

Use Supavisor (Supabase's connection pooler) for application connections:

```javascript
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

// For API queries (use pooled connection)
export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// For direct database access with connection pooling
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_POOL_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

export async function query(text, params) {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text, duration, rows: result.rowCount });
    return result;
  } catch (error) {
    console.error('Database error', { text, error });
    throw error;
  }
}
```

### Security Best Practices

```javascript
// 1. Use Row-Level Security (RLS)
// In Supabase dashboard, enable RLS on all tables

// 2. Create service role-protected procedures
CREATE OR REPLACE FUNCTION get_content_for_user(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  title TEXT,
  summary TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT c.id, c.title, c.summary
  FROM content c
  WHERE c.source_id IN (
    SELECT source_id FROM user_subscriptions
    WHERE user_id = p_user_id AND active = TRUE
  )
  AND c.is_deleted = FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

// 3. Validate inputs client-side AND server-side
import z from 'zod';

const SearchSchema = z.object({
  query: z.string().min(1).max(500),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0)
});

async function search(params) {
  const validated = SearchSchema.parse(params);
  // Use validated params only
  return searchContent(validated.query, {
    limit: validated.limit,
    offset: validated.offset
  });
}

// 4. Use prepared statements (automatic with Supabase client)
const { data, error } = await supabaseAdmin
  .from('content')
  .select('*')
  .eq('id', contentId);  // Parameterized automatically
```

### Managing API Keys

```javascript
// Runtime environment detection
function isProduction() {
  return process.env.NODE_ENV === 'production';
}

// Key validation
const requiredKeys = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
];

const serverRequiredKeys = [
  ...requiredKeys,
  'SUPABASE_SERVICE_ROLE_KEY'
];

if (isProduction()) {
  const missing = serverRequiredKeys.filter(key => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

// Rotate keys periodically in dashboard
// Never expose service role key in client-side code
// Use RLS policies instead of checking keys in logic
```

---

## 7. Production Checklist

- [ ] Enable Row-Level Security (RLS) on all tables
- [ ] Set up PostgreSQL roles: `anon`, `authenticated`, `service_role`
- [ ] Create RLS policies for data access control
- [ ] Enable backups (Supabase provides daily backups on paid plans)
- [ ] Set up database monitoring and alerts
- [ ] Implement rate limiting on API endpoints
- [ ] Use connection pooling (Supavisor) for application connections
- [ ] Store service role key in secure secret manager (not .env)
- [ ] Enable HTTPS only for all connections
- [ ] Implement audit logging with `content_changes` table
- [ ] Regular backup tests and restoration procedures
- [ ] Monitor query performance with `pg_stat_statements`
- [ ] Set up database maintenance (VACUUM, ANALYZE) schedule
- [ ] Test failover procedures
- [ ] Document schema changes and migrations

---

## References

1. [Supabase Getting Started](https://supabase.com/docs/guides/getting-started)
2. [Supabase Client Setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
3. [PostgreSQL Schema Design Best Practices](https://reintech.io/blog/best-practices-database-schema-design-postgresql)
4. [PostgreSQL Full-Text Search](https://www.postgresql.org/docs/current/textsearch.html)
5. [PostgreSQL Full-Text Search Implementation](https://oneuptime.com/blog/post/2026-01-21-postgresql-full-text-search/view)
6. [UUID v7 Performance](https://maciejwalkowiak.com/blog/postgres-uuid-primary-key/)
7. [PostgreSQL Audit Trails](https://oneuptime.com/blog/post/2026-01-25-postgresql-audit-trails-triggers/view)
8. [Supabase Connection Pooling](https://supabase.com/docs/guides/database/connecting-to-postgres)
9. [Supabase PgBouncer](https://supabase.com/blog/supabase-pgbouncer)
10. [Connection Management](https://supabase.com/docs/guides/database/connection-management)
