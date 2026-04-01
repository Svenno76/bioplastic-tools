# Bioplasticsportal Content Tracker — Schema Documentation

**Version:** 1.0  
**Created:** 2026-04-01  
**Status:** Production-Ready

---

## Overview

Six content tables store bioplasticsportal.com data with full-text search, change tracking, and audit logging.

| Table | Purpose | Records | Uniqueness |
|-------|---------|---------|-----------|
| **news** | Industry announcements | 100+ | URL unique |
| **blog_posts** | In-depth articles | 20+ | URL unique |
| **companies** | Organization directory | 188 | URL unique |
| **events** | Conferences & workshops | 21+ | URL unique |
| **market_studies** | Research reports | 10+ | URL unique |
| **glossary_terms** | Technical reference | 50+ | Term unique |

---

## Table Specifications

### 1. NEWS
Stores latest industry announcements and press releases.

**Columns:**
- `id` — UUID, primary key, auto-generated
- `title` — Text, required (article headline)
- `url` — Text, unique, required (source URL for deduplication)
- `published_at` — Timestamp with timezone (article publish date)
- `summary` — Text, optional (short excerpt)
- `full_content` — Text, optional (article body)
- `source_url` — Text, optional (where scraped from)
- `change_status` — Text, default 'new' (one of: 'new', 'updated', 'unchanged')
- `created_at` — Timestamp, auto-set (when record inserted)
- `updated_at` — Timestamp, auto-updated (when record modified)

**Indexes:**
- `url` (unique) — Prevents duplicates
- `published_at DESC` — Query recent articles
- `created_at DESC` — Query by sync time
- `change_status` — Filter by sync state
- Full-text search (GIN) on title, summary, full_content

**Query Examples:**
```sql
-- Find new articles added today
SELECT title, published_at FROM news 
WHERE change_status = 'new' AND published_at > now() - interval '1 day'
ORDER BY published_at DESC;

-- Full-text search
SELECT title, ts_rank(to_tsvector('english', title || ' ' || summary), q) as rank
FROM news, plainto_tsquery('english', 'bioplastic') q
WHERE to_tsvector('english', title || ' ' || summary) @@ q
ORDER BY rank DESC;
```

---

### 2. BLOG_POSTS
Stores in-depth analytical articles.

**Columns:**
- `id` — UUID primary key
- `title` — Text, required
- `url` — Text, unique, required
- `published_at` — Timestamp
- `author` — Text, optional (article author)
- `summary` — Text, optional
- `full_content` — Text, optional
- `change_status` — Text, default 'new'
- `created_at`, `updated_at` — Timestamps

**Indexes:**
- `url` (unique)
- `published_at DESC`
- `author` (filter by author)
- `created_at DESC`
- Full-text search (GIN)

---

### 3. COMPANIES
Stores company directory (188 bioplastic organizations).

**Columns:**
- `id` — UUID primary key
- `name` — Text, required
- `url` — Text, unique, required (company profile URL)
- `description` — Text, optional
- `industry` — Text, optional (e.g., "Polymer Manufacturing", "Retail")
- `headquarters_location` — Text, optional
- `change_status` — Text, default 'new'
- `created_at`, `updated_at` — Timestamps

**Indexes:**
- `url` (unique)
- `name` (search by company name)
- `industry` (filter by sector)
- `created_at DESC`
- Full-text search (GIN)

---

### 4. EVENTS
Stores conferences, trade shows, workshops.

**Columns:**
- `id` — UUID primary key
- `title` — Text, required
- `url` — Text, unique, required
- `event_date` — Date, optional (when event occurs)
- `location` — Text, optional (city/venue)
- `description` — Text, optional
- `registration_url` — Text, optional (sign-up link)
- `change_status` — Text, default 'new'
- `created_at`, `updated_at` — Timestamps

**Indexes:**
- `url` (unique)
- `event_date ASC` (upcoming events)
- `location` (filter by city)
- `created_at DESC`
- Full-text search (GIN)

**Query Examples:**
```sql
-- Upcoming events in next 30 days
SELECT title, event_date, location FROM events 
WHERE event_date BETWEEN now()::date AND (now() + interval '30 days')::date
ORDER BY event_date ASC;
```

---

### 5. MARKET_STUDIES
Stores research reports and market analyses.

**Columns:**
- `id` — UUID primary key
- `title` — Text, required
- `url` — Text, unique, required
- `published_at` — Timestamp
- `publisher` — Text, optional (research firm name)
- `summary` — Text, optional
- `change_status` — Text, default 'new'
- `created_at`, `updated_at` — Timestamps

**Indexes:**
- `url` (unique)
- `published_at DESC` (recent reports)
- `publisher` (filter by firm)
- `created_at DESC`
- Full-text search (GIN)

---

### 6. GLOSSARY_TERMS
Stores technical definitions and terminology.

**Columns:**
- `id` — UUID primary key
- `term` — Text, unique, required (e.g., "PLA", "Biodegradable")
- `definition` — Text, optional
- `related_terms` — Text array, optional (related keywords)
- `change_status` — Text, default 'new'
- `created_at`, `updated_at` — Timestamps

**Indexes:**
- `term` (unique)
- `created_at DESC`
- Full-text search (GIN)

**Query Examples:**
```sql
-- Find term by keyword
SELECT term, definition FROM glossary_terms 
WHERE to_tsvector('english', term || ' ' || definition) @@ 
      plainto_tsquery('english', 'polymer')
ORDER BY term;
```

---

## Auxiliary Tables

### SYNC_LOG
Audit trail for scraper operations.

**Columns:**
- `id` — UUID primary key
- `table_name` — Text (which table was modified)
- `action` — Text (insert/update/delete/sync_start/sync_end)
- `rows_affected` — Int (how many rows)
- `synced_at` — Timestamp (when it happened)
- `success` — Boolean (did it succeed?)
- `error_message` — Text (if failed, why?)
- `sync_duration_ms` — Int (how long did it take?)

**Purpose:** Track scraper performance and debug failures.

---

## Key Design Patterns

### 1. Deduplication by URL
Every content table has a `UNIQUE(url)` constraint. This prevents duplicate inserts:
```sql
-- If URL already exists, this will fail with unique violation
-- Scraper should catch and UPDATE instead
INSERT INTO news (url, title, ...) VALUES (...);
```

### 2. Change Status Tracking
Three-valued enum tracks sync state:
- `new` — Record inserted this sync
- `updated` — Record modified this sync
- `unchanged` — Record unchanged since last sync

**Use in scraper:**
```javascript
const { data: existing } = await supabase
  .from('news')
  .select('*')
  .eq('url', newUrl);

if (existing.length === 0) {
  // Insert new record with status='new'
} else {
  // Check if content changed
  if (contentChanged) {
    // Update with status='updated'
  } else {
    // Update with status='unchanged'
  }
}
```

### 3. Full-Text Search (FTS)
Weighted vectors ensure titles match with higher relevance:
```sql
-- Query by relevance
SELECT title, ts_rank(...) as relevance
FROM news
WHERE to_tsvector(...) @@ q
ORDER BY relevance DESC;
```

### 4. Automatic Timestamps
Trigger functions auto-update `updated_at` on every change:
```sql
-- When UPDATE happens, trigger fires and sets updated_at = now()
-- No need for scraper to manage this manually
```

---

## Constraints & Validation

| Constraint | Purpose | Effect |
|-----------|---------|--------|
| `UNIQUE(url)` | Deduplication | Insert fails if URL exists |
| `change_status IN ('new', 'updated', 'unchanged')` | Valid states | Insert/update fails if invalid |
| `id UUID PRIMARY KEY` | Uniqueness | Guaranteed unique record ID |
| `TIMESTAMPTZ` | Timezone safety | Handles DST, UTC conversion |

---

## Performance Considerations

### Index Coverage
- B-tree indexes on `url`, `published_at`, `created_at` enable fast filtering
- GIN indexes on `tsvector` enable fast full-text search
- Composite indexes not used (schema keeps it simple for now)

### Query Performance Targets
- Filter by URL: < 1ms (unique index)
- Filter by date range: < 100ms (date index)
- Full-text search: < 500ms (GIN index, up to 1000 records)

### Scaling
Schema fits in Supabase free tier:
- 500K rows limit
- 1GB storage
- Current projected: ~300 rows (6 tables × 50 avg items)

Plenty of headroom for growth.

---

## Maintenance

### Checking Index Health
```sql
-- List all indexes
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename;

-- Check unused indexes (slow query after time)
SELECT * FROM pg_stat_user_indexes
WHERE idx_scan = 0;
```

### Monitoring Table Growth
```sql
-- Size of each table
SELECT 
  tablename,
  pg_size_pretty(pg_total_relation_size(tablename::regclass)) as size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(tablename::regclass) DESC;
```

---

## Troubleshooting

### Problem: "Unique violation on url"
**Cause:** Trying to insert duplicate URL  
**Solution:** Check if URL exists first; if yes, UPDATE instead of INSERT

### Problem: FTS returns no results
**Cause:** Text not tokenized properly  
**Solution:** Use `plainto_tsquery()` for user input, not raw `tsquery()`

### Problem: `updated_at` not changing
**Cause:** Trigger not firing (rare)  
**Solution:** Manually verify trigger exists: `SELECT trigger_name FROM information_schema.triggers WHERE trigger_name LIKE 'trigger_%'`

### Problem: Slow queries on date range
**Cause:** Missing index  
**Solution:** Check if `published_at` index exists and is being used

---

## Migration Notes

If schema needs changes later:
1. Create migration SQL file in `.planning/phases/`
2. Test in Supabase SQL Editor first
3. Document reason for change
4. Update this document

**Do not modify tables in production without testing first.**

---

## Summary

✓ 6 content tables designed for web scraping  
✓ Full-text search enabled on all content tables  
✓ Change tracking built-in (new/updated/unchanged)  
✓ Audit logging via sync_log table  
✓ Automatic timestamp management via triggers  
✓ Deduplication via unique URL constraints  
✓ Ready for Phase 2 (Scraper implementation)

---

**Next Phase:** Phase 2 — Content Scraper Development
