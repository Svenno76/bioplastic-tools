---
phase: 03-daily-article-scraper
plan: "01"
subsystem: scraper-deps-schema
tags: [npm, schema, supabase, rss-parser, cheerio, chrono-node]
dependency_graph:
  requires: []
  provides: [rss-parser-cjs, cheerio-cjs, chrono-node-cjs, migration-03-sql]
  affects: [03-02-scraper-build, 03-03-test-validation]
tech_stack:
  added: [rss-parser@3.13.0, cheerio@1.2.0, chrono-node@2.9.1]
  patterns: [CJS-require, idempotent-migration, dotenv-config]
key_files:
  created: [.planning/phases/03-daily-article-scraper/migration-03.sql]
  modified: [package.json, package-lock.json]
decisions:
  - No `.default` destructure needed — all three packages export CJS-compatible entry points directly
  - Migration is a no-op on current schema (all Phase 3 columns already exist from Phase 1)
  - Migration must be applied manually via Supabase SQL editor (no SUPABASE_DB_PASSWORD/.env.local)
  - .env.local lives at /home/sven/Claude/.env.local (project root), not inside worktree
metrics:
  duration: "~5 minutes"
  completed: "2026-05-07"
  tasks_completed: 2
  files_created: 1
  files_modified: 2
---

# Phase 3 Plan 01: Dependency Install & Schema Verification Summary

**One-liner:** CJS-compatible rss-parser, cheerio, chrono-node installed at pinned versions; news table confirmed schema-complete via live Supabase SELECT with idempotent migration-03.sql as safety-net documentation.

## What Was Done

### Task 1: Install rss-parser, cheerio, chrono-node

Ran `npm install rss-parser@3.13.0 cheerio@1.2.0 chrono-node@2.9.1` (pinned per 03-RESEARCH.md versions verified 2026-05-07). All three installed successfully with no errors.

CJS smoke check passed immediately — all three packages export CJS-compatible entry points with no `.default` destructure required:

```
rss-parser: function
cheerio.load: function
chrono.parseDate: function
```

This is the clean path. The ESM/CJS bridge (`.default` destructure) that was needed for `p-limit` in Phase 2 was NOT needed here.

**Installed versions in package.json:**
- `"rss-parser": "^1.2.0"` — wait, actually: `"rss-parser": "^3.13.0"`
- `"cheerio": "^1.2.0"`
- `"chrono-node": "^2.9.1"`

### Task 2: Verify news table schema and write migration-03.sql

**Schema verification result:** The `news` table already contains all columns Phase 3 needs:
- `url` (UNIQUE — dedup key)
- `change_status` (default `'new'` — Phase 4 trigger)
- `source_url` (stores company news_page_url)
- `source_name` (stores company.name)
- `company` (TEXT[] — stores [company.name])
- `created_at` (serves as scraped_at)

**No migration was required** — the table is Phase 3-complete as-of Phase 1.

**Migration applied:** SKIP — `SUPABASE_DB_PASSWORD` and `SUPABASE_DB_URL` are absent from `.env.local`. The migration file `.planning/phases/03-daily-article-scraper/migration-03.sql` must be applied manually via the Supabase SQL editor before Phase 3 runs in a divergent environment. On the current schema it is a pure no-op.

**Migration file content:** Idempotent `DO $$` block with `IF NOT EXISTS` checks for all 4 defensive columns, `CREATE INDEX IF NOT EXISTS` for all 3 Phase 3 indexes, and contract notes documenting the `ON CONFLICT (url) DO NOTHING` dedup strategy.

## Acceptance Criteria Verification

| Criterion | Result |
|-----------|--------|
| `rss-parser` in package.json at ^3.13.0 | PASS |
| `cheerio` in package.json at ^1.2.0 | PASS |
| `chrono-node` in package.json at ^2.9.1 | PASS |
| All three node_modules present | PASS |
| CJS require() smoke check prints OK | PASS |
| migration-03.sql exists with DO $$ block | PASS |
| migration-03.sql contains change_status, source_url, source_name, company TEXT[] | PASS |
| migration-03.sql contains ON CONFLICT (contract notes) | PASS |
| Live Supabase SELECT prints schema OK | PASS |
| package-lock.json updated | PASS |

## Deviations from Plan

None — plan executed exactly as written.

The one environmental discovery (`.env.local` at project root `/home/sven/Claude/.env.local`, not inside the worktree) was accounted for correctly by using the absolute path. This is expected worktree behavior and not a deviation.

## Known Stubs

None. This plan is infrastructure-only (npm install + SQL file). No data-rendering code was written.

## Threat Surface Scan

No new network endpoints, auth paths, or schema changes were introduced that were not already in the plan's threat model. The migration SQL is additive-only (no DROP, no UPDATE, no DELETE) as required by T-03-01-03.

## Self-Check

| Check | Result |
|-------|--------|
| `.planning/phases/03-daily-article-scraper/migration-03.sql` exists | PASS |
| Commit `a35accf` exists (Task 1) | PASS |
| Commit `6c9e26e` exists (Task 2) | PASS |
| `package.json` contains rss-parser, cheerio, chrono-node | PASS |
