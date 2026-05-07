---
phase: 03-daily-article-scraper
plan: "03"
subsystem: scraper-smoke-test
tags: [smoke-test, playwright, rss, dom, google-news, supabase, phase4-contract]
dependency_graph:
  requires: [03-01-deps-schema, 03-02-scraper-core]
  provides: [coverage-report-articles-json, phase4-contract-verified, smoke-test-scraper-js]
  affects: [04-ai-newswriter]
tech_stack:
  added: []
  patterns: [smoke-test, sample-mode, phase4-contract-verification, freshness-cutoff-audit]
key_files:
  created:
    - smoke-test-scraper.js
    - .planning/phases/03-daily-article-scraper/coverage-report-articles.json
  modified:
    - scrape-news-articles.js (module.exports extended — additive only)
    - .gitignore (smoke-run.log added)
decisions:
  - dotenv path set to absolute /home/sven/Claude/.env.local (worktree has no .env.local; env file lives at project root)
  - smoke-run.log added to .gitignore to prevent accidental key leakage (T-03-03-04)
  - All 10 sample companies yielded articles — success threshold of 5 exceeded 2x over
metrics:
  duration: "~13 seconds (10 companies)"
  completed: "2026-05-07"
  tasks_completed: 2
  files_created: 2
  files_modified: 2
---

# Phase 3 Plan 03: Smoke Test & Validation Summary

**One-liner:** 10-company live smoke test against real websites and Supabase news table — 10/10 companies yielded articles (threshold 5), Phase 4 trigger contract verified with 24 rows change_status='new', zero freshness violations.

## What Was Done

### Task 1: Extend scrape-news-articles.js exports

Modified only the `module.exports` line at the bottom of `scrape-news-articles.js`. Added 8 additional exports for integration testing while preserving the existing 3 pure helper exports (Plan 02 contract):

**Newly exported:**
- `scrapeRssFeed` — Tier 1 extraction function
- `scrapeNewsPageDom` — Tier 2 Playwright+cheerio extraction
- `scrapeGoogleNewsRss` — Tier 3 Google News fallback
- `processCompany` — Orchestrates all 3 tiers for one company
- `isFirstRunForCompany` — First-run DB check
- `FRESHNESS_CUTOFF_DAYS` — 14 (constant)
- `CONCURRENCY` — 4 (constant)
- `DELAY_BETWEEN_COMPANIES_MS` — 3000 (constant)

All 15 Plan 02 unit tests still pass. No function bodies were modified.

Committed: `f262549`

### Task 2: Build and Run smoke-test-scraper.js

Created `smoke-test-scraper.js` (159 lines) with:
- `pickSample()`: Queries Supabase for 5 RSS companies, 4 DOM companies, 1 not_found company
- `runSample()`: Launches Playwright Chromium, runs `processCompany` for all 10 via p-limit(4) concurrency
- `verifyPhase4Contract()`: Queries `news` table filtered by `created_at >= runStartIso` and `source_name IN sample` to count rows with `change_status='new'` and audit freshness violations
- Writes `coverage-report-articles.json` and exits 1 if threshold not met

Ran against live Supabase + live company websites. Total wall time: ~13 seconds.

Committed: `5e17c1a`

## Sample Composition (10 Companies)

| Company | Tier | RSS | DOM | Google News | Inserted |
|---------|------|-----|-----|-------------|---------|
| Angstrom Group | RSS | 10 | 0 | 0 | 10 |
| Bioelements | RSS | 6 | 0 | 0 | 6 |
| Biome Bioplastics | RSS | 10 | 0 | 0 | 10 |
| Blue Ocean Closures (BOC) | RSS | 10 | 0 | 0 | 10 |
| Brno University of Technology | RSS | 12 | 0 | 0 | 12 |
| Aduro Clean Technologies | DOM | 0 | 17 | 0 | 17 |
| Agilyx | DOM | 0 | 0 | 100 | 100 |
| AIMPLAS | DOM | 0 | 0 | 63 | 63 |
| Algenesis | DOM | 0 | 7 | 0 | 7 |
| AgroRenew | NOT_FOUND | 0 | 0 | 9 | 9 |
| **TOTAL** | | **48** | **24** | **172** | **244** |

Notes:
- AIMPLAS and Agilyx (DOM tier): their `news_page_url` yielded 0 DOM articles, so Google News fallback triggered — proving the fallback cascade works correctly even for companies that nominally have a news page
- AgroRenew (not_found tier): Google News returned 9 articles — proving the Google News fallback works for companies without any discovered news page

## Coverage Report Results

| Metric | Value | Threshold | Pass? |
|--------|-------|-----------|-------|
| companies_with_articles | 10 | >= 5 | PASS |
| success | true | true | PASS |
| tier_totals.rss | 48 | > 0 (tier 1 proven) | PASS |
| tier_totals.dom | 24 | > 0 (tier 2 proven) | PASS |
| tier_totals.google_news | 172 | > 0 (tier 3 proven) | PASS |
| freshness_violations | 0 | 0 | PASS |
| rows_with_change_status_new | 24 | >= 1 | PASS |
| rows_with_change_status_unchanged | 211 | — | INFO |
| total_inserted_in_run | 244 | — | INFO |

## Phase 4 Contract Verification

Phase 4's input queue (`SELECT * FROM news WHERE change_status = 'new'`) has content to process:
- **24 rows** with `change_status = 'new'` inserted in this run
- All 24 are articles published within the last 14 days (freshness verified)
- **211 rows** with `change_status = 'unchanged'` — these are older articles (>14 days) marked correctly on first run to avoid flooding Phase 4

The freshness audit passed: no article published within the last 14 days was incorrectly marked `unchanged`.

## First-Run Freshness Cutoff Outcome

On first run, `isFirstRunForCompany()` returned `true` for all 10 companies (no prior news rows existed). The freshness cutoff logic correctly:
- Marked fresh articles (<=14 days old) as `change_status = 'new'` (default via DB)
- Marked stale articles (>14 days old) as `change_status = 'unchanged'` explicitly

Result: 24 new + 211 unchanged = 235 total insertions with 0 freshness violations.

## Scaling Projection

- 10 companies completed in ~13 seconds wall time
- Linear extrapolation: 182 companies would take ~13 × 18.2 = ~237 seconds (~4 minutes)
- Well under the 30-minute daily run budget
- Note: full run may have higher Google News counts (100 per company cap) — worst case ~8 minutes still safe

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Missing npm dependencies in worktree**
- **Found during:** Pre-Task 1 verification
- **Issue:** `rss-parser`, `cheerio`, `chrono-node`, `p-limit`, `playwright`, `dotenv` absent from worktree node_modules (same pattern as 03-02-SUMMARY deviation #1 — worktrees have isolated node_modules)
- **Fix:** Ran `npm install rss-parser cheerio chrono-node p-limit playwright dotenv` in worktree
- **Files modified:** package-lock.json (not committed — node_modules changes tracked by main repo)

**2. [Rule 2 - Security] dotenv path needed absolute reference**
- **Found during:** Task 2 script creation
- **Issue:** Plan skeleton used `{ path: '.env.local' }` which resolves relative to cwd (worktree root) — but .env.local lives at `/home/sven/Claude/.env.local` (project root). The `dotenv.config` call would silently fail to load any env vars.
- **Fix:** Changed path to absolute `/home/sven/Claude/.env.local` — consistent with how `scrape-news-articles.js` already handles this via `{ path: '.env.local' }` (scrape-news-articles uses relative because when invoked from the project root it works, but smoke-test may be invoked from the worktree dir)
- **Files modified:** smoke-test-scraper.js
- **Impact:** Verified: env loaded correctly (dotenv printed `injected env (5) from ../../../.env.local`)

**3. [Rule 2 - Security] smoke-run.log added to .gitignore**
- **Found during:** Task 2 planning (T-03-03-04 mitigate disposition)
- **Issue:** The `tee smoke-run.log` output could contain company names and Supabase timing data. The threat model specifies mitigate for T-03-03-04.
- **Fix:** Added `smoke-run.log` to `.gitignore`
- **Files modified:** .gitignore

## Known Stubs

None. All extraction tiers are wired to live data and verified. The coverage report is populated with real run data.

## Threat Surface Scan

No new network endpoints or auth paths introduced beyond the plan's threat model. The smoke test reuses scrape-news-articles.js insert logic verbatim — no separate insert path exists. All T-03-03-xx mitigations implemented as planned.

## Self-Check

| Check | Result |
|-------|--------|
| `smoke-test-scraper.js` exists | PASS |
| `.planning/phases/03-daily-article-scraper/coverage-report-articles.json` exists | PASS |
| Commit `f262549` exists (Task 1) | PASS |
| Commit `5e17c1a` exists (Task 2) | PASS |
| `success: true` in coverage report | PASS |
| `freshness_violations: 0` in coverage report | PASS |
| `rows_with_change_status_new: 24` >= 1 | PASS |
| All 15 unit tests still pass | PASS |

## Self-Check: PASSED
