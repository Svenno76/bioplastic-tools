# Phase 1: Supabase Setup & Schema Design — Execution Plan

**Phase Goal:** Provision Supabase project, design and implement PostgreSQL schema for all 6 content sections, validate connection and schema integrity.

**Success Criteria:**
- ✓ Supabase project created and authenticated
- ✓ All 6 tables created with proper indexes
- ✓ Full-text search configured
- ✓ Environment credentials secured in .env.local
- ✓ Connection validated with test data
- ✓ Schema documentation complete

---

## Task Breakdown

### Task 1.1: Create Supabase Project & Get Credentials
**Outcome:** Supabase account, project provisioned, API keys retrieved

1. Go to https://supabase.com and sign up (or log in)
2. Create project `bioplasticsportal` in eu-central-1 (matches your GCP region)
3. From Settings → API, copy:
   - Project URL
   - `service_role` key (server-side)
   - `anon` key (client-side)
4. Create `.env.local`:
   ```
   SUPABASE_URL=https://xxx.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=eyJhbG...
   SUPABASE_ANON_KEY=eyJhbG...
   ```
5. Verify `.env.local` in `.gitignore`

**Deliverable:** `.env.local` with credentials

---

### Task 1.2: Design PostgreSQL Schema
**Outcome:** SQL schema with all 6 tables

Create tables for:
- **news** — URL (unique), title, published_at, summary, full_content, change_status
- **blog_posts** — URL (unique), title, author, published_at, full_content, change_status
- **companies** — URL (unique), name, description, industry, change_status
- **events** — URL (unique), title, event_date, location, description, change_status
- **market_studies** — URL (unique), title, published_at, publisher, summary, change_status
- **glossary_terms** — Term (unique), definition, related_terms, change_status

All tables include:
- id (UUID primary key)
- created_at, updated_at (timestamps)
- change_status ('new'/'updated'/'unchanged')
- Indexes: unique URL, timestamp descending, full-text search

**Deliverable:** schema.sql file

---

### Task 1.3: Create Tables in Supabase
Execute schema.sql in Supabase SQL Editor. Verify all 6 tables exist and indexes are created.

**Deliverable:** Tables visible in Supabase dashboard

---

### Task 1.4: Set Up Full-Text Search
Create GIN indexes with weighted tsvector on title/summary/content for each table.

Test FTS query:
```sql
SELECT title FROM news 
WHERE to_tsvector('english', title || ' ' || summary) @@ plainto_tsquery('english', 'bioplastic')
LIMIT 5;
```

**Deliverable:** FTS indexes created and tested

---

### Task 1.5: Set Up Change Tracking
Create trigger to auto-update `updated_at` on record changes.

Optional: Create sync_log table for audit trail.

**Deliverable:** Triggers configured

---

### Task 1.6: Test Connection from Node.js
Install `@supabase/supabase-js` and dotenv. Write test script that:
1. Inserts test record
2. Queries records
3. Validates connection

Run: `node test-supabase-connection.js`

**Deliverable:** Test passes, connection confirmed

---

### Task 1.7: Document Schema
Create SCHEMA.md with:
- Table descriptions
- Field definitions
- Index strategy
- FTS explanation
- Example queries for Phase 2
- Troubleshooting

**Deliverable:** SCHEMA.md complete

---

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| Quota exceeded | Free tier handles 500K rows easily |
| Credentials leaked | .env.local in .gitignore |
| Timezone issues | Use TIMESTAMPTZ, not TIMESTAMP |
| Schema changes later | Design carefully now, document |

## Success Checklist

- [ ] Supabase project created
- [ ] Credentials in .env.local
- [ ] All 6 tables created
- [ ] Indexes verified
- [ ] FTS tested
- [ ] Node.js connection test passes
- [ ] Schema.md documented

---

## Open TODOs (added 2026-04-14)

- [ ] **Review all table columns** — audit each of the 6 tables to confirm current columns match actual data available on bioplasticsportal.com
  - [ ] Add `tags TEXT[]` column to all relevant tables — capture the frontmatter tags/categories attached to each content item (articles, blog posts, etc.)
  - [ ] Check if any other fields are present on the site but missing from the schema (e.g. author images, company logos, country, social links)
  - [ ] `companies` table: linkedin_profile, twitter_profile, rss_feed columns were scripted (add-columns.sql) — confirm whether these were actually applied in Supabase

---

**Duration:** 1–2 hours  
**Ready to execute:** Yes  
**Created:** 2026-04-01
