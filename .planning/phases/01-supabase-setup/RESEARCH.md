# Phase 1 Research: Supabase & PostgreSQL Schema Design

## Research Summary

This phase requires understanding:
1. Supabase project setup and authentication
2. PostgreSQL schema design for content storage
3. Full-text search implementation
4. Change tracking mechanisms
5. Security best practices

## Key Findings

### Supabase Setup
- Free tier: 500K rows, 1GB storage, realtime enabled
- Two connection types:
  - Direct (port 5432): for migrations, one-time operations
  - Pooled (port 6543, Supavisor): for applications, long-running
- Authentication: `anon` key (public) + `service_role` key (private)
- Node.js client: `@supabase/supabase-js`

### PostgreSQL Schema Design (3NF)
- Separate tables per content type (news, blogs, companies, events, market studies, glossary)
- UUID v7 primary keys (time-ordered, better for index performance)
- UNIQUE constraints on URLs at database level
- TIMESTAMPTZ for all timestamps
- GIN indexes for full-text search, B-tree for URL/date lookups

### Full-Text Search (PostgreSQL native)
- `to_tsvector()` converts text to searchable tokens
- Weighted vectors: 'A' (title) > 'B' (summary) > 'C' (body)
- `plainto_tsquery()` for user input (safer than websearch)
- GIN indexes enable fast queries
- Trigram indexes (`pg_trgm`) for fuzzy matching

### Change Tracking Pattern
- `created_at`: Insert timestamp (never changes)
- `updated_at`: Last modification (auto-updated by trigger)
- `change_status`: 'new' / 'updated' / 'unchanged' (app-set)
- Optional: Audit table with old/new JSONB snapshots

### Security & Best Practices
- Connection pooling required for applications
- SERVICE_ROLE_KEY only in server code, never in frontend
- .env.local pattern with dotenv
- Row-Level Security (RLS) for future data isolation
- Migrations via direct connection, app via pooled

## Recommendations for This Project

1. **Use UUID v7** — inserts always append to index, no fragmentation
2. **Index strategy**: UNIQUE(url), INDEX(created_at DESC), GIN(fts_vector)
3. **Change tracking**: simple `change_status` column (no JSONB audit for v1)
4. **FTS**: 3-column weights (title > summary > content)
5. **Secrets**: .env.local + dotenv, never hardcode keys

## Resources

- Supabase: https://supabase.com/docs/guides/getting-started
- PostgreSQL FTS: https://www.postgresql.org/docs/current/textsearch.html
- UUID Performance: https://maciejwalkowiak.com/blog/postgres-uuid-primary-key/
- Connection Pooling: https://supabase.com/docs/guides/database/connecting-to-postgres

## Decision Points for Phase 1

1. ✓ Use Supabase (not Firebase, not custom DB)
2. ✓ PostgreSQL native (not Elasticsearch)
3. ✓ Separate tables (not JSONB document model)
4. ✓ UUID v7 primary keys
5. ✓ GIN full-text indexes with weights

All decisions align with project requirements and best practices.
