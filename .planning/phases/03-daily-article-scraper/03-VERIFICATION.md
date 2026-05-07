---
phase: 03-daily-article-scraper
verified: 2026-05-07T22:00:00Z
status: human_needed
score: 8/9 must-haves verified
overrides_applied: 0
---

# Phase 3: Daily Article Scraper Verification Report

**Phase Goal:** Build a daily article scraper that processes 134+ companies from Phase 2, applies a three-tier extraction strategy (RSS → Playwright DOM → Google News RSS fallback), stores new articles in the Supabase news table with deduplication and a 14-day freshness cutoff, and verify the Phase 4 contract (rows with change_status='new') is satisfied.
**Verified:** 2026-05-07T22:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | rss-parser, cheerio, and chrono-node are installed and require()-able from a CJS script | PASSED (after npm install) | Packages in package.json + package-lock.json at pinned versions; NOT present in node_modules on main working tree until `npm install` is run. After `npm install`: `node_modules/rss-parser`, `node_modules/cheerio`, `node_modules/chrono-node` all present. See note below. |
| 2 | The news table has all columns Phase 3 needs (url UNIQUE, change_status, source_url, source_name, company TEXT[], published_at, summary, full_content, created_at) | VERIFIED | Live Supabase SELECT confirmed all columns in 03-01-SUMMARY.md; migration-03.sql is idempotent safety net |
| 3 | Three-tier extraction is implemented: RSS-first, then Playwright DOM, then Google News RSS fallback | VERIFIED | scrape-news-articles.js lines 84-167 implement all three tiers; coverage-report-articles.json proves all three ran in production (RSS=48, DOM=24, GN=172) |
| 4 | Articles are deduplicated at DB level via ON CONFLICT (url) DO NOTHING | VERIFIED | `upsert(rows, { onConflict: 'url', ignoreDuplicates: true })` at line 184; UNIQUE constraint confirmed in Phase 1 schema |
| 5 | First-run freshness cutoff: articles older than 14 days get change_status='unchanged'; fresh articles use DB default 'new' | VERIFIED | `FRESHNESS_CUTOFF_DAYS = 14` at line 22; `isStale()` used in `insertArticles()` at lines 176-177; smoke test confirms freshness_violations=0 and 211 unchanged rows |
| 6 | Concurrency capped at p-limit(4) with 3-second inter-company delay | VERIFIED | `CONCURRENCY = 4` (line 20), `DELAY_BETWEEN_COMPANIES_MS = 3000` (line 21), `pLimit(CONCURRENCY)` at line 292, `sleep(DELAY_BETWEEN_COMPANIES_MS)` at line 300 |
| 7 | 10-company smoke test runs end-to-end: ≥5/10 companies yield articles | VERIFIED | coverage-report-articles.json: `"companies_with_articles": 10`, `"success": true`; 10/10 exceeded the 5 threshold |
| 8 | Phase 4 contract verified: rows with change_status='new' exist in news table | VERIFIED | coverage-report-articles.json: `"rows_with_change_status_new": 24` |
| 9 | scrape-results.json is written with per-company counts | PARTIAL | scrape-results.json NOT present on disk. The file is written by `main()` in scrape-news-articles.js (line 320) but `main()` was never invoked directly — only processCompany was called via exports from the smoke test. coverage-report-articles.json contains the equivalent per-company data. |

**Score:** 8/9 truths verified (1 partial)

---

### Deferred Items

None. All Phase 3 concerns are either verified or partially met within this phase.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `scrape-news-articles.js` | Daily article scraper — main entrypoint (min 250 lines) | VERIFIED | 354 lines; all required imports, three tiers, freshness cutoff, dedup, exports |
| `scrape-news-articles.test.js` | Unit tests for normalizeUrl, parseDate, isStale | VERIFIED | 81 lines, 15 tests (plan required ≥13), all passing after npm install |
| `smoke-test-scraper.js` | Sample-mode runner for 10-company integration test (min 80 lines) | VERIFIED | 174 lines; contains all required strings |
| `.planning/phases/03-daily-article-scraper/migration-03.sql` | Idempotent schema migration | VERIFIED | Contains DO $$, change_status, source_url, source_name, company TEXT[], idx_news_url, ON CONFLICT |
| `.planning/phases/03-daily-article-scraper/coverage-report-articles.json` | Coverage report with per-company counts and success flag | VERIFIED | Contains companies_with_articles, success:true, freshness_violations:0, rows_with_change_status_new:24 |
| `.planning/phases/03-daily-article-scraper/scrape-results.json` | Run report with per-company stats (must_have from plan 03-02) | MISSING | Not present on disk. main() writes it but was never invoked. The smoke test produces coverage-report-articles.json with equivalent per-company data instead. Not a goal-blocking gap — scraper writes it on every `node scrape-news-articles.js` run. |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| scrape-news-articles.js | Supabase companies table | `.from('companies').select(...).or(...)` | WIRED | Line 276-278: queries with `news_page_url.not.is.null,rss_feed_url.not.is.null,discovery_status.eq.not_found` |
| scrape-news-articles.js | Supabase news table | `.from('news').upsert(..., { onConflict: 'url', ignoreDuplicates: true })` | WIRED | Lines 183-185: upsert with correct conflict strategy |
| scrape-news-articles.js | rss-parser | `const Parser = require('rss-parser')` | WIRED | Line 9; used in scrapeRssFeed() lines 87-88 |
| scrape-news-articles.js | cheerio | `const cheerio = require('cheerio')` | WIRED | Line 10; `cheerio.load(html)` at line 111 |
| scrape-news-articles.js | Google News RSS | `news.google.com/rss/search?q=...` | WIRED | Line 150 in scrapeGoogleNewsRss() |
| scrape-news-articles.js | p-limit | `const { default: pLimit } = require('p-limit'); pLimit(4)` | WIRED | Lines 8, 292 |
| smoke-test-scraper.js | scrape-news-articles.js | `require('./scrape-news-articles')` | WIRED | Line 16; imports processCompany, constants |
| smoke-test-scraper.js | Supabase news table | `.from('news').select(...).gte('created_at', runStartIso)` | WIRED | Lines 83-86: Phase 4 contract verification query |
| coverage-report-articles.json | Phase 4 trigger contract | `"rows_with_change_status_new": 24` | WIRED | Computed by verifyPhase4Contract(), persisted to JSON |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| scrape-news-articles.js (Tier 1) | `feed.items` | `rssParser.parseURL(rss_feed_url)` — live RSS feed | Yes — 48 RSS articles in smoke run | FLOWING |
| scrape-news-articles.js (Tier 2) | `results` (cheerio links) | `page.content()` via Playwright + `cheerio.load(html)` | Yes — 24 DOM articles in smoke run | FLOWING |
| scrape-news-articles.js (Tier 3) | `feed.items` | `rssParser.parseURL('news.google.com/rss/search...')` | Yes — 172 GN articles in smoke run | FLOWING |
| coverage-report-articles.json | `companiesWithArticles`, `phase4_contract` | Live Supabase INSERT + SELECT results | Yes — 244 total rows inserted, 24 with status 'new' | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Unit tests pass | `node --test scrape-news-articles.test.js` | 15 pass, 0 fail (after npm install) | PASS |
| All required exact strings present in scraper | grep for 13 required strings | All 13 found | PASS |
| coverage-report-articles.json shows success | grep for `"success": true` | Found | PASS |
| All three tiers proven in production data | coverage report per_company analysis | RSS=48, DOM=24, GN=172 | PASS |
| Phase 4 contract satisfied | coverage report phase4_contract.rows_with_change_status_new | 24 | PASS |
| Freshness cutoff enforced | coverage report freshness_violations | 0 | PASS |

**Note on npm install requirement:** Running `node --test scrape-news-articles.test.js` directly on the main working tree fails with `MODULE_NOT_FOUND: rss-parser` because the three Phase 3 dependencies (`rss-parser`, `cheerio`, `chrono-node`) are declared in `package.json` and locked in `package-lock.json` but were NOT installed in `node_modules`. After running `npm install`, all 15 tests pass. This is because the original work was done in git worktrees with isolated `node_modules`. The fix is always `npm install` — this is standard Node.js practice, not a code defect. However, a new contributor or CI runner would need to know this.

---

### Requirements Coverage

The plan frontmatter uses internal `PHASE3-*` requirement IDs that do not appear in `REQUIREMENTS.md` (which uses FR/NFR scheme). Mapping provided below:

| Plan Requirement ID | REQUIREMENTS.md Mapping | Description | Status | Evidence |
|--------------------|------------------------|-------------|--------|----------|
| PHASE3-SCHEMA-VERIFY | FR2.1 (Store in PostgreSQL), FR2.3 (dedup) | News table columns confirmed sufficient | SATISFIED | migration-03.sql + live SELECT in 03-01-SUMMARY |
| PHASE3-DEPS-INSTALL | (implementation concern) | rss-parser, cheerio, chrono-node in package.json | SATISFIED | package.json + package-lock.json; `npm install` required to actualize |
| PHASE3-CORE-SCRAPER | FR1.2 (extract title/URL/date/summary), FR2.1 | scrape-news-articles.js 354-line implementation | SATISFIED | File verified substantive, all three tiers implemented |
| PHASE3-RSS-TIER | FR1.2 | RSS extraction via rss-parser | SATISFIED | scrapeRssFeed() at lines 84-102; 48 articles in smoke run |
| PHASE3-DOM-TIER | FR1.2 | Playwright + cheerio DOM extraction | SATISFIED | scrapeNewsPageDom() at lines 104-145; 24 articles in smoke run |
| PHASE3-GOOGLE-NEWS-FALLBACK | FR1.2 | Google News RSS fallback | SATISFIED | scrapeGoogleNewsRss() at lines 147-167; 172 articles in smoke run |
| PHASE3-DEDUP | FR2.3 (deduplication) | DB-level upsert with onConflict:'url' | SATISFIED | Line 184: `upsert(rows, { onConflict: 'url', ignoreDuplicates: true })` |
| PHASE3-FRESHNESS-CUTOFF | FR2.4 (change status tracking) | 14-day first-run freshness cutoff | SATISFIED | FRESHNESS_CUTOFF_DAYS=14 + isStale() + 0 violations in smoke |
| PHASE3-LIVE-VALIDATION | (integration test) | 10-company smoke test end-to-end | SATISFIED | 10/10 companies yielded articles (threshold 5) |
| PHASE3-COVERAGE-REPORT | FR3.4 (log sync results) | coverage-report-articles.json written | SATISFIED | File present with all required fields |
| PHASE3-PHASE4-CONTRACT-VERIFY | FR2.4 (change status 'new') | Phase 4 trigger queue populated | SATISFIED | 24 rows with change_status='new' confirmed in live Supabase |

**Note on orphaned REQUIREMENTS.md requirement IDs:** `REQUIREMENTS.md` does not use `PHASE3-*` IDs. The FR/NFR IDs in REQUIREMENTS.md do not declare a `Phase 3` mapping. The plan IDs are self-contained tracking within the plan system. No orphaned REQUIREMENTS.md IDs for Phase 3.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `smoke-test-scraper.js` | 9 | Hardcoded absolute path `/home/sven/Claude/.env.local` — machine-specific, fails silently on other machines | Warning | Smoke test non-portable; identified in code review CR-01 |
| `scrape-news-articles.js` | 99, 141 | Silent catch in scrapeRssFeed/scrapeNewsPageDom — returns `[]` on any error; "no articles" and "fetch failed" indistinguishable | Info | Debugging difficult; identified in code review IN-01 |
| `scrape-news-articles.js` | 112 | DOM regex `202[0-9]` stops matching in 2030 | Info | No immediate impact; identified in code review IN-02 |
| `scrape-news-articles.js` | 31-37 | No Supabase env var validation in getSupabase() | Warning | Confusing downstream errors if .env.local missing; identified in code review WR-01 |

No STUB-classified patterns found. The `return []` in catch blocks is not a stub — it's deliberate error handling that causes graceful degradation to the next tier.

---

### Human Verification Required

#### 1. Full 134+ Company Run Validation

**Test:** Run `node scrape-news-articles.js` against the full 182-company dataset (134+ with news_page_url/rss_feed_url)
**Expected:** Completes without crash, scrape-results.json is written, articles appear in Supabase news table, run completes in under 30 minutes (estimated ~4 minutes from 10-company extrapolation)
**Why human:** The smoke test covered 10 companies. The full run is the production validation that the phase goal "processes 134+ companies" is met end-to-end. Cannot verify without executing against live external sites.

#### 2. Subsequent-Run Deduplication Behavior

**Test:** Run the smoke test or scraper twice on the same companies
**Expected:** Second run produces 0 new inserts (all articles already in news table), no freshness violations, no errors
**Why human:** The deduplication logic (`ignoreDuplicates: true`) is correct in code but has not been tested with a second run. Idempotency of the Phase 4 trigger (change_status not overwritten for existing rows) needs to be confirmed in production.

#### 3. Smoke Test Portability (CR-01 Fix Needed)

**Test:** Run `node smoke-test-scraper.js` from a different machine or directory
**Expected:** Credentials load correctly via relative path; smoke test succeeds
**Why human:** The hardcoded path `/home/sven/Claude/.env.local` (line 9 of smoke-test-scraper.js) means this only works on the current machine. Since the fix was identified in the code review (CR-01) but not applied, a human needs to either apply the fix or confirm the tool is intentionally machine-specific.

---

### Gaps Summary

**No blocking gaps.** The phase goal is substantively achieved:

- scrape-news-articles.js (354 lines) implements the complete three-tier extraction pipeline with all required guards, dedup, freshness cutoff, and concurrency controls
- Unit tests (15/15 passing) verify the three pure helper functions
- Smoke test (10/10 companies, 244 articles inserted, 24 with change_status='new', 0 freshness violations) proves end-to-end integration
- Phase 4 contract satisfied: 24 rows with change_status='new' in the live Supabase news table

**One artifact partially meets its plan spec:** `scrape-results.json` (plan 03-02 must-have) is not present on disk because `main()` was never invoked directly — only the smoke test ran via exported functions. The equivalent data is in `coverage-report-articles.json`. This file will be auto-created on the first full daily run (`node scrape-news-articles.js`).

**Three human verification items** prevent status `passed`:
1. Full 134+ company run not yet executed (phase goal says "processes 134+ companies")
2. Second-run deduplication idempotency not tested in production
3. Smoke test portability (CR-01 hardcoded path) needs fix or acceptance

---

_Verified: 2026-05-07T22:00:00Z_
_Verifier: Claude (gsd-verifier)_
