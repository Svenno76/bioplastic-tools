# Bioplasticsportal News Intelligence System — Roadmap

## Vision

Monitor 182+ bioplastics companies daily. Find new articles on their news/press pages, use Claude AI to write polished news stories, and publish them instantly to the bioplastic-website GitHub repo — so bioplasticsportal.com is always first to cover breaking bioplastics industry news.

## Phase Structure

### Phase 1: Supabase Setup & Schema Design ✅
**Duration:** 1 day  
**Goal:** Provision Supabase project, design schema, create tables

**Deliverables:**
- Supabase project created and authenticated
- 6 content tables created (companies, news, blog_posts, events, market_studies, glossary_terms)
- 182 companies loaded from GitHub repo markdown files
- Connection validated

**Success:** ✅ Done — 182 companies in Supabase, schema queryable

---

### Phase 2: News Page Discovery
**Duration:** ~1 day  
**Goal:** For each of the 182 companies, find and store the URL of their news/press/blog page

**Deliverables:**
- `news_page_url` column added to companies table in Supabase
- Playwright-based scraper that visits each company website and finds their news/press/blog page
- Discovery results stored in Supabase (URL + confidence score + page type)
- Coverage report: how many companies have a discoverable news page

**Success:** 60%+ of companies have a news page URL stored in Supabase

---

### Phase 3: Daily Article Scraper
**Duration:** ~1–2 days  
**Goal:** Scrape each discovered news page daily, extract new articles, store in Supabase

**Deliverables:**
- Scraper that visits each company's news page
- Extracts: article title, URL, publish date, content/summary
- Deduplication by URL (no re-processing known articles)
- `scraped_articles` table in Supabase
- Change detection: only new articles trigger the AI writer

**Success:** New articles from company news pages appear in Supabase within 24h of publication

---

### Phase 4: AI Newswriter + GitHub Publisher
**Duration:** ~1–2 days  
**Goal:** For each new article found, Claude writes a polished news story and publishes it to GitHub

**Deliverables:**
- Claude API integration: sends scraped article → receives polished news story
- Story formatted as Hugo-compatible markdown (frontmatter: title, date, tags, company, category, source)
- Auto-published to `bioplastic-website` GitHub repo under `content/news/`
- Story filename: `YYYY-MM-DD-slug.md`

**Success:** New article scraped → story live on bioplastic-website within minutes (fully automated)

---

### Phase 5: Scheduling & Monitoring
**Duration:** ~1 day  
**Goal:** Daily cron runs the full pipeline automatically; failures are visible

**Deliverables:**
- Scheduled job (cron or GitHub Actions) running daily
- Pipeline: scrape → detect new → write story → publish
- Sync log in Supabase: timestamp, articles found, stories published, errors
- Error alerting (email or log file)

**Success:** Pipeline runs daily without manual intervention; failures are logged and visible

---

## Timeline

| Phase | Status | Duration | Goal |
|-------|--------|----------|------|
| 1 | ✅ Complete | 1 day | Supabase + 182 companies |
| 2 | 🔄 Next | ~1 day | News page discovery |
| 3 | Waiting | ~1–2 days | Daily article scraper |
| 4 | Waiting | ~1–2 days | AI newswriter + GitHub publish |
| 5 | Waiting | ~1 day | Scheduling + monitoring |

**Last updated:** 2026-05-04

## Technology Stack

- **Backend:** Node.js
- **Web scraping:** Playwright (already installed)
- **Database:** Supabase PostgreSQL (project: bioplasticsportal)
- **AI writing:** Claude API (Anthropic SDK)
- **Publishing:** GitHub API or git push → bioplastic-website repo
- **Scheduling:** cron (local) or GitHub Actions (TBD in Phase 5)

## Risks & Mitigation

| Risk | Probability | Mitigation |
|------|-------------|-----------|
| Company websites block scrapers | Medium | Respectful crawling, user-agent, delays |
| News page structure varies widely | High | Multiple discovery heuristics (/news, /press, /blog etc.) |
| AI-written story quality inconsistent | Low | Consistent prompt template, review first few |
| GitHub publish fails | Low | Retry logic, fallback to local file queue |
| Supabase free tier pauses (inactivity) | Medium | Keep-alive ping or upgrade to Pro |

---

**Created:** 2026-04-01  
**Pivoted:** 2026-05-04 — New direction: company news intelligence + AI newswriter
