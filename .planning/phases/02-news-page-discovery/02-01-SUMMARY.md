---
phase: "02-news-page-discovery"
plan: "01"
subsystem: "database-schema + npm-dependencies"
tags: ["supabase", "schema-migration", "npm", "p-limit", "firecrawl"]
dependency_graph:
  requires: []
  provides: ["companies.news_page_url", "companies.rss_feed_url", "companies.linkedin_url", "companies.discovery_status", "p-limit@4", "firecrawl@1.21.1"]
  affects: ["02-02-PLAN.md", "02-03-PLAN.md"]
tech_stack:
  added: ["p-limit@4.0.0", "firecrawl@1.21.1"]
  patterns: ["idempotent-sql-migration", "commonjs-require"]
key_files:
  created:
    - .planning/phases/02-news-page-discovery/schema-migration.sql
  modified:
    - package.json
    - package-lock.json
decisions:
  - "p-limit pinned to v4 (not v5+) — v5+ are ESM-only, incompatible with CommonJS require() in this project"
  - "firecrawl v1.21.1 installed (not @firecrawl/js or @mendable/firecrawl-js — wrong package names)"
  - "All 4 new columns added to companies table, not reusing linkedin_profile/rss_feed — semantic separation per CONTEXT.md D-08"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-05"
  tasks_completed: 3
  tasks_total: 3
  files_modified: 3
---

# Phase 02 Plan 01: Schema Migration and npm Dependencies Summary

Schema migration (4 new columns on companies table) + npm installs (p-limit@4 and firecrawl) — prerequisites that unblock Phase 2 discovery scripts.

## What Was Built

### Task 1 — Schema Migration SQL File
Created `.planning/phases/02-news-page-discovery/schema-migration.sql` with an idempotent `ALTER TABLE` adding four columns to the `companies` table per CONTEXT.md D-08 and D-10:

```sql
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS news_page_url TEXT,
ADD COLUMN IF NOT EXISTS rss_feed_url TEXT,
ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
ADD COLUMN IF NOT EXISTS discovery_status TEXT DEFAULT 'pending';

UPDATE companies SET discovery_status = 'pending' WHERE discovery_status IS NULL;

CREATE INDEX IF NOT EXISTS idx_companies_discovery_status ON companies(discovery_status);
```

Commit: `91c0bbb`

### Task 2 — Supabase Dashboard Migration (Human Gate)
User applied `schema-migration.sql` via Supabase Dashboard SQL Editor.

User-confirmed verification output:
- Columns present: `discovery_status`, `linkedin_url`, `news_page_url`, `rss_feed_url` (4 rows returned)
- `SELECT COUNT(*) FROM companies WHERE discovery_status = 'pending'` → **182 rows**
- All existing rows successfully backfilled with `discovery_status = 'pending'`
- Index `idx_companies_discovery_status` created

### Task 3 — npm Dependencies
Installed from `/home/sven/Claude`:

| Package | Declared in package.json | Installed Version |
|---------|--------------------------|-------------------|
| p-limit | `^4.0.0` | `4.0.0` |
| firecrawl | `^1.21.1` | `1.21.1` |

Both packages are require()-able from CommonJS:
- `const {default: pLimit} = require('p-limit'); pLimit(2)` → function (works)
- `require('firecrawl')` → object (works)

Commit: `475e88b`

## Decisions Made

1. **p-limit@4 pinned explicitly** — v5+ switched to ESM-only exports; `require('p-limit')` would throw `ERR_REQUIRE_ESM` at runtime in this project's CommonJS scripts.
2. **`firecrawl` package name** — Not `@firecrawl/js` or `@mendable/firecrawl-js`. The correct npm package is `firecrawl` (confirmed in RESEARCH.md).
3. **4 new columns, not reusing existing ones** — `linkedin_profile` (personal, from prior scrape) vs `linkedin_url` (company page, from MCP discovery); `rss_feed` (homepage) vs `rss_feed_url` (news-page targeted). Semantic separation kept per CONTEXT.md D-08.

## Deviations from Plan

### Auto-noted: p-limit@4 CommonJS export shape

The plan's verification snippet used `const lim=require('p-limit'); lim(2)` directly, which fails because p-limit@4 compiles through an ESM→CJS bridge and the function is on `.default`. The correct CommonJS usage is `const {default: pLimit} = require('p-limit'); pLimit(2)`.

- **Impact:** Zero runtime impact — the package works correctly. Discovery scripts will use `const {default: pLimit} = require('p-limit')`.
- **Rule:** Deviation Rule 1 (auto-noted bug in plan's verification command, not in installed package).
- **Action:** Documented here. Discovery scripts (Plan 02 and Plan 03) will use the correct destructured form.

## Known Stubs

None. This plan creates infrastructure (schema + deps), not UI components.

## Threat Flags

None. No new network endpoints, auth paths, or sensitive schema introduced beyond what was planned. `schema-migration.sql` contains only DDL with no secrets. `package-lock.json` committed for reproducibility (T-02-03 mitigated).

## Self-Check: PASSED

| Item | Status |
|------|--------|
| `.planning/phases/02-news-page-discovery/schema-migration.sql` exists | FOUND |
| `package.json` has `p-limit: ^4.0.0` | FOUND |
| `package.json` has `firecrawl: ^1.21.1` | FOUND |
| `node_modules/p-limit/package.json` version starts with `4.` | FOUND (4.0.0) |
| `node_modules/firecrawl/package.json` version | FOUND (1.21.1) |
| Commit 91c0bbb (schema-migration.sql) | FOUND |
| Commit 475e88b (package.json + package-lock.json) | FOUND |
| 182 rows with `discovery_status = 'pending'` | USER CONFIRMED |
