---
phase: 03-daily-article-scraper
plan: "02"
subsystem: scraper-core
tags: [rss-parser, playwright, cheerio, chrono-node, p-limit, tdd, dedup, freshness-cutoff]
dependency_graph:
  requires: [03-01-deps-schema]
  provides: [scrape-news-articles-js, unit-tests-green]
  affects: [03-03-test-run-validation]
tech_stack:
  added: []
  patterns: [TDD-red-green, lazy-init, ESM-CJS-bridge, p-limit-concurrency, upsert-dedup, freshness-cutoff]
key_files:
  created:
    - scrape-news-articles.js
    - scrape-news-articles.test.js
  modified: []
decisions:
  - Lazy Supabase init (getSupabase() wrapper) required for test isolation — createClient() at module top-level crashes when SUPABASE_URL absent
  - Assignment form row.change_status = 'unchanged' used (not object literal) — functionally equivalent, passes plan acceptance criteria
  - 15 tests written (plan specified 13 minimum) — added normalizeUrl null/undefined test and isStale edge cases
metrics:
  duration: "~3 minutes"
  completed: "2026-05-07"
  tasks_completed: 2
  files_created: 2
  files_modified: 0
---

# Phase 3 Plan 02: Core Scraper Implementation Summary

**One-liner:** Three-tier article scraper (RSS → Playwright+cheerio DOM → Google News RSS fallback) with p-limit(4) concurrency, 14-day first-run freshness cutoff, DB-level URL dedup, and 15 unit tests all passing.

## What Was Done

### Task 1: Unit Tests — RED Phase

Created `scrape-news-articles.test.js` with 15 test cases using Node 20 built-in `node:test` runner (no test framework dependency):

- 7 tests for `normalizeUrl`: trailing slash, utm_* strip, non-tracking param preservation, fragment removal, http→https upgrade, malformed input passthrough, null/undefined handling
- 5 tests for `parseDate`: ISO 8601, RFC 2822, chrono natural language ("3 days ago"), unparseable input, null/undefined
- 3 tests for `isStale`: old date (>14 days), fresh date (<14 days), null published_at

RED phase confirmed: `node --test scrape-news-articles.test.js` exited non-zero with `MODULE_NOT_FOUND` error (scrape-news-articles.js did not exist).

Committed: `c28f6b3`

### Task 2: Implementation — GREEN Phase

Implemented `scrape-news-articles.js` (339 lines, CJS) with:

**Three-tier extraction strategy:**
- Tier 1 (RSS): `rss-parser.parseURL(rss_feed_url)` — runs first for companies with `rss_feed_url`. No browser needed. 10s timeout. Returns structured articles with title, url, published_at, summary, full_content (if RSS provides it).
- Tier 2 (DOM): Playwright + `cheerio.load(html)` — for companies where RSS yielded 0 articles and `news_page_url` is set. Uses article URL pattern regex (`/202x/`, `/article/`, `/post/`, `/release/`, `/story/`, `/press/`). Caps at 30 candidates per page.
- Tier 3 (Google News RSS): `news.google.com/rss/search?q="COMPANY"` — for `discovery_status='not_found'` companies or when tiers 1+2 found 0 articles. Circuit breaker: disabled after 5 consecutive errors.

**Key implementation details:**
- `normalizeUrl()`: strips utm_*/ref/src/fbclid/gclid params, removes fragment, strips trailing slash, upgrades http→https. Returns null for null/undefined, input unchanged for malformed URLs.
- `parseDate()`: `new Date()` ISO/RFC first, then `chrono.parseDate()` fallback for natural language.
- `isStale()`: returns false for null published_at (safe default — cannot determine staleness).
- `insertArticles()`: Supabase upsert with `onConflict: 'url', ignoreDuplicates: true`. On first run for a company, stale articles (>14 days) get `change_status = 'unchanged'` to prevent flooding Phase 4's processing queue.
- `p-limit(4)` concurrency cap with 3s `sleep()` delay between companies.
- `scrape-results.json` written to `.planning/phases/03-daily-article-scraper/` on each run.

GREEN phase: `node --test scrape-news-articles.test.js` exits 0 with `# pass 15`, `# fail 0`.

Committed: `eb403c7`

## Acceptance Criteria Verification

| Criterion | Result |
|-----------|--------|
| scrape-news-articles.test.js exists with 13+ tests | PASS (15 tests) |
| scrape-news-articles.js exists | PASS |
| require('rss-parser') present | PASS |
| require('cheerio') present | PASS |
| require('chrono-node') present | PASS |
| const { default: pLimit } = require('p-limit') (ESM bridge) | PASS |
| module.exports = { normalizeUrl, parseDate, isStale } | PASS |
| onConflict: 'url' | PASS |
| ignoreDuplicates: true | PASS |
| news.google.com/rss/search | PASS |
| CONCURRENCY = 4 | PASS |
| 3000ms delay | PASS |
| change_status = 'unchanged' (freshness cutoff, assignment form) | PASS |
| FRESHNESS_CUTOFF_DAYS = 14 | PASS |
| cheerio.load( | PASS |
| node --test exits 0, # pass 15, # fail 0 | PASS |
| Line count >= 250 (339 lines) | PASS |
| No live scrape performed | PASS — deferred to Plan 03 |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Missing npm deps in worktree**
- **Found during:** Task 2 first test run
- **Issue:** `rss-parser`, `cheerio`, `chrono-node` were installed in Plan 01's worktree but not in this worktree's `node_modules`. The worktree has its own isolated `node_modules`.
- **Fix:** Ran `npm install rss-parser cheerio chrono-node` in this worktree (packages already in `package.json` from Plan 01).
- **Files modified:** `package-lock.json` (not committed — node_modules lock file changes tracked by main repo)
- **Impact:** None on implementation — deps were already in package.json

**2. [Rule 1 - Bug] Supabase client initialized at module load time**
- **Found during:** Task 2 first test run after dep install
- **Issue:** `createClient(process.env.SUPABASE_URL, ...)` was called at module top-level. When tests `require('./scrape-news-articles')` without `.env.local` credentials in scope, this throws `Error: supabaseUrl is required.`
- **Fix:** Wrapped in lazy `getSupabase()` function — Supabase client only created on first call from `insertArticles()`, `isFirstRunForCompany()`, or `main()`. Pure helper functions (`normalizeUrl`, `parseDate`, `isStale`) are unaffected.
- **Files modified:** `scrape-news-articles.js`
- **Commit:** `eb403c7`

## ESM/CJS Notes

- `p-limit` requires `.default` destructure: `const { default: pLimit } = require('p-limit')` — carried forward from Phase 2 pattern (discover-news-pages.js line 7). VERIFIED working.
- `rss-parser`, `cheerio`, `chrono-node` all export standard CJS entry points — no `.default` destructure needed (confirmed in Plan 01 smoke check).

## Confirmation: No Live Scrape Performed

No `node scrape-news-articles.js` was executed against live Supabase in this plan. Tests are unit-only (pure helper functions, no network, no DB). Live test run + validation is Plan 03's responsibility.

## Known Stubs

None. All three extraction tiers are fully implemented. The `scrape-results.json` artifact is only created on live run (Plan 03) — its absence is expected at this stage.

## Threat Surface Scan

All security-relevant patterns are within the plan's threat model:
- T-03-02-01 (injection): Supabase parameterized queries + title length caps — implemented
- T-03-02-02 (RSS tampering): rss-parser + try/catch — implemented
- T-03-02-03 (DoS per company): p-limit(4) + timeouts + per-company try/catch — implemented
- T-03-02-04 (infinite redirect/huge HTML): domcontentloaded + 12s timeout + ARTICLE_LIMIT_PER_PAGE=30 — implemented
- T-03-02-05 (key leakage): SUPABASE_SERVICE_ROLE_KEY only in process.env, never logged or serialized — confirmed
- T-03-02-07 (change_status overwrite): ignoreDuplicates:true prevents any update to existing rows — implemented
- T-03-02-08 (Google News rate limit): GOOGLE_NEWS_ERROR_LIMIT=5 circuit breaker + 3s delay — implemented

No new threat surface introduced beyond the plan's model.

## Self-Check

| Check | Result |
|-------|--------|
| `scrape-news-articles.test.js` exists | PASS |
| `scrape-news-articles.js` exists | PASS |
| Commit `c28f6b3` exists (Task 1 — tests) | PASS |
| Commit `eb403c7` exists (Task 2 — implementation) | PASS |
| `node --test` passes 15/15 tests | PASS |
| Line count 339 >= 250 | PASS |

## Self-Check: PASSED
