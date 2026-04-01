# Phase 1 Context

## What We're Building

PostgreSQL schema in Supabase to store bioplasticsportal.com content:
- 6 content types (news, blogs, companies, events, market studies, glossary)
- Full-text search enabled
- Change tracking (new/updated/unchanged)
- Deduplication by URL

## Key Design Decisions

1. **UUIDs (v7)** instead of integers for better index performance with frequent inserts
2. **TIMESTAMPTZ** for all dates to handle timezone conversions
3. **Unique URLs** at database level (enforced constraint, not in app)
4. **Weighted full-text search** — titles matter more than summaries
5. **change_status column** — tracks sync state (new/updated/unchanged)
6. **Audit triggers** — auto-update `updated_at` on changes

## Why This Schema

- **Normalized** — separate tables for each content type (no nullable columns)
- **Searchable** — GIN full-text indexes for fast queries
- **Auditable** — change tracking for scraper deduplication
- **Scalable** — handles 500K+ rows within Supabase free tier
- **Production-ready** — enforced uniqueness, proper indexes, audit logs

## What Happens Next (Phase 2)

Scraper will:
1. Fetch content from bioplasticsportal.com
2. Extract title, URL, date, summary, content
3. Check if URL exists in DB (deduplication)
4. Insert new or update existing records
5. Set change_status appropriately

Schema must be stable before scraper development.

## Not in Scope (Phase 1)

- Data migration from other sources
- Row-level security (RLS) policies
- Advanced analytics
- Replication or backup automation
