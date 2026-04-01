# Bioplasticsportal Content Tracker — Roadmap

## Phase Structure

### Phase 1: Supabase Setup & Schema Design
**Duration:** ~1 day  
**Goal:** Provision Supabase project, design schema, create tables

**Deliverables:**
- Supabase project created and authenticated
- Database schema designed and implemented
- All 6 content tables created (news, blog_posts, companies, events, market_studies, glossary_terms)
- Full-text search indices configured
- Connection validated

**Success:** Schema ready to receive data, tables queryable

---

### Phase 2: Content Scraper Implementation
**Duration:** ~2 days  
**Goal:** Build scraper that extracts all content sections

**Deliverables:**
- Scraper code (Node.js/Python/Go TBD)
- Handles all 6 content sections
- Pagination support
- Structured data extraction (title, URL, date, content, etc.)
- Error handling and retries
- Rate limiting/respectful crawling

**Success:** Scraper successfully extracts 100+ items from site

---

### Phase 3: Supabase Sync & Deduplication
**Duration:** ~1 day  
**Goal:** Connect scraper to Supabase, implement deduplication

**Deliverables:**
- Sync logic (insert/update existing records)
- Deduplication by URL
- Change detection (new/updated/unchanged flagging)
- Transaction handling for data integrity
- Sync logging

**Success:** First full sync completes, data appears in Supabase

---

### Phase 4: Scheduled Automation
**Duration:** ~1 day  
**Goal:** Set up daily automated sync

**Deliverables:**
- Scheduled job configuration (cron/cloud scheduler/GitHub Actions)
- Environment setup (.env.local, credentials)
- Logging and monitoring
- Error alerting

**Success:** Daily sync runs automatically at specified time

---

### Phase 5: Claude Code Skill Integration
**Duration:** ~1 day  
**Goal:** Create `/bioplasticsportal-sync` skill for manual control

**Deliverables:**
- Skill that triggers manual sync
- Skill that checks sync status
- Skill output shows: items synced, changes detected, next scheduled run
- Integration with Claude Code

**Success:** `/bioplasticsportal-sync` invocable and functional

---

### Phase 6: Testing & Documentation
**Duration:** ~1 day  
**Goal:** Validate system, document for future maintenance

**Deliverables:**
- Integration tests (scraper → DB)
- Schema documentation
- Setup guide for running locally
- Troubleshooting guide
- Data quality checks

**Success:** All content sections verified, system documented

---

## Timeline

| Phase | Status | Duration | Starts | Ends |
|-------|--------|----------|--------|------|
| 1 | Ready | 1 day | 2026-04-01 | 2026-04-02 |
| 2 | Waiting | 2 days | 2026-04-02 | 2026-04-04 |
| 3 | Waiting | 1 day | 2026-04-04 | 2026-04-05 |
| 4 | Waiting | 1 day | 2026-04-05 | 2026-04-06 |
| 5 | Waiting | 1 day | 2026-04-06 | 2026-04-07 |
| 6 | Waiting | 1 day | 2026-04-07 | 2026-04-08 |

**Total:** ~7 days to full functionality

## Technology Stack (To Confirm)

- **Backend:** Node.js or Python (TBD)
- **Scraping:** Cheerio/Beautiful Soup or Puppeteer (TBD)
- **Database:** Supabase PostgreSQL
- **Scheduling:** GitHub Actions / Cloud Tasks / Cron (TBD)
- **Skill Framework:** Claude Code skills (JavaScript)

## Risks & Mitigation

| Risk | Probability | Mitigation |
|------|-------------|-----------|
| Website structure changes break scraper | Medium | Make selectors configurable, version content structure |
| Rate limiting from site | Low | Respectful crawling, rate limiting in code |
| Supabase quota exceeded | Low | Monitor usage, set alerts |
| Scheduled job fails silently | Low | Logging + monitoring, manual fallback via skill |

## Next Steps

1. **Phase 1 Start:** Begin with Supabase setup
2. After Phase 1: Review schema with actual site content
3. After Phase 2: Test scraper output, validate extraction
4. Final review: Full end-to-end test before going live

---

**Created:** 2026-04-01  
**Last Updated:** 2026-04-01
