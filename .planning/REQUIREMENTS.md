# Bioplasticsportal Content Tracker — Requirements

## Functional Requirements

### FR1: Content Scraping
- **FR1.1** Scraper must retrieve content from all 6 sections of bioplasticsportal.com
- **FR1.2** Extract structured data: title, URL, publish date, content/summary, author (if present)
- **FR1.3** Handle pagination (multiple pages per section)
- **FR1.4** Preserve HTML structure where relevant (links, formatting)

### FR2: Supabase Integration
- **FR2.1** Store content in PostgreSQL tables with proper normalization
- **FR2.2** Schema includes metadata tables: news, blog_posts, companies, events, market_studies, glossary_terms
- **FR2.3** Support deduplication (URL-based primary keys)
- **FR2.4** Track sync timestamp and change status (new/updated/unchanged)
- **FR2.5** Full-text search enabled on content columns

### FR3: Scheduling
- **FR3.1** Automated daily sync (scheduled job)
- **FR3.2** Manual trigger via `/bioplasticsportal-sync` skill
- **FR3.3** Scheduled job runs without user intervention
- **FR3.4** Logs sync results (success/failure, items processed)

### FR4: Change Detection
- **FR4.1** Compare new content against existing records
- **FR4.2** Flag new entries, updates, and deletions
- **FR4.3** Track change history (optional: audit trail)

### FR5: Error Handling
- **FR5.1** Graceful handling of network errors, timeouts, parsing failures
- **FR5.2** Retry logic with exponential backoff
- **FR5.3** Alert on critical failures (database down, scraper broken)

## Non-Functional Requirements

### NFR1: Performance
- **NFR1.1** Scrape + sync < 5 minutes for full run
- **NFR1.2** Database queries responsive (< 1 second)

### NFR2: Reliability
- **NFR2.1** 99% uptime for scheduled jobs
- **NFR2.2** No data loss on sync failures (idempotent operations)

### NFR3: Maintainability
- **NFR3.1** Well-documented code and schema
- **NFR3.2** Configuration externalized (API keys, URLs)
- **NFR3.3** Easily updatable content selectors (CSS/XPath)

### NFR4: Security
- **NFR4.1** Supabase credentials stored securely (.env.local, not committed)
- **NFR4.2** No sensitive data logged
- **NFR4.3** Rate limiting on API calls to respect site

## Constraints

- **C1** Must use Supabase (managed PostgreSQL)
- **C2** Must respect bioplasticsportal.com robots.txt and rate limits
- **C3** Daily schedule only (no sub-daily frequency)
- **C4** Content must be publicly available (no login/paywall content)

## Data Model — Core Tables

**news**
- id (UUID, PK), title, url (unique), published_at, summary, full_content, created_at, updated_at, change_status

**blog_posts**
- id (UUID, PK), title, url (unique), published_at, author, summary, full_content, created_at, updated_at, change_status

**companies**
- id (UUID, PK), name, url (unique), description, industry, created_at, updated_at, change_status

**events**
- id (UUID, PK), title, url (unique), event_date, location, description, created_at, updated_at, change_status

**market_studies**
- id (UUID, PK), title, url (unique), published_at, publisher, summary, created_at, updated_at, change_status

**glossary_terms**
- id (UUID, PK), term (unique), definition, related_terms (array), created_at, updated_at, change_status

## Success Metrics

- 100+ news articles indexed
- 20+ blog posts indexed
- 188 company profiles indexed
- 21+ events indexed
- 10+ market studies indexed
- 50+ glossary terms indexed
- Daily sync success rate > 95%
- Average sync duration < 5 minutes
- Zero data loss across syncs
