---
phase: 03-daily-article-scraper
reviewed: 2026-05-07T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - scrape-news-articles.js
  - scrape-news-articles.test.js
  - smoke-test-scraper.js
findings:
  critical: 1
  warning: 3
  info: 3
  total: 7
status: issues_found
---

# Phase 3: Code Review Report

**Reviewed:** 2026-05-07
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Three files reviewed: the main scraper (`scrape-news-articles.js`), its unit test suite (`scrape-news-articles.test.js`), and the smoke-test integration script (`smoke-test-scraper.js`).

The core logic is sound — the three-tier extraction cascade, deduplication, first-run detection, and circuit breaker are all correctly implemented. The unit tests are thorough for the pure helpers. One critical issue exists in the smoke test (hardcoded absolute path for credential loading that fails silently). Three warnings cover missing input validation on Supabase credentials, a dead code path in URL filtering, and an opaque magic number. Three info items cover the silent error swallowing in tier extractors, a year-range limitation in the DOM regex, and a minor skipped-count inaccuracy.

## Critical Issues

### CR-01: Hardcoded absolute path for `.env.local` in smoke test causes silent credential failure

**File:** `smoke-test-scraper.js:9`
**Issue:** `require('dotenv').config({ path: '/home/sven/Claude/.env.local' })` uses a machine-specific absolute path. On any other machine or CI runner this silently loads nothing — `dotenv` returns `{ error: ... }` which is not checked. `process.env.SUPABASE_URL` and `process.env.SUPABASE_SERVICE_ROLE_KEY` are then `undefined`. `createClient(undefined, undefined)` succeeds at construction time, and the failure only surfaces as a confusing DB error on the first query, not as a "credentials not loaded" message.

**Fix:**
```js
// Use a relative path (resolved from the script's location) so it works on any machine
require('dotenv').config({ path: require('path').resolve(__dirname, '.env.local') });
```

## Warnings

### WR-01: No validation that Supabase env vars are set before constructing client

**File:** `scrape-news-articles.js:31-37`
**Issue:** `getSupabase()` calls `createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)` without checking whether the env vars are defined. If `.env.local` is missing or misconfigured, both values are `undefined` and `createClient` returns a client that silently fails on every DB call, producing confusing downstream errors rather than an early-fail message.

**Fix:**
```js
function getSupabase() {
  if (!supabase) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local');
    }
    supabase = createClient(url, key);
  }
  return supabase;
}
```

The same pattern applies to the module-level `createClient` call in `smoke-test-scraper.js` at lines 18-21.

### WR-02: Dead logic in DOM anchor filter — hash carve-out is never effective

**File:** `scrape-news-articles.js:120`
**Issue:** The condition `if (href.includes('#') && !href.includes('/news/')) return;` is intended to filter out same-page anchor links. However, `href` at this point is the result of `new URL(href, newsPageUrl).href` (line 118), which preserves the hash. The hash is only stripped later by `normalizeUrl`. So the carve-out `!href.includes('/news/')` does nothing useful — a URL like `https://example.com/news/article#section` would pass through this guard but then have its fragment stripped by `normalizeUrl` anyway. The condition could accidentally admit hash-only anchors (e.g. `https://example.com/page#top`) if the path contains `/news/`.

The correct guard should strip the hash before testing the article regex, or rely solely on the regex and remove the hash check:
```js
// Option: strip fragment before dedup/regex checks
const cleanHref = href.split('#')[0];
if (seen.has(cleanHref) || !articleRegex.test(cleanHref)) return;
seen.add(cleanHref);
// use cleanHref for normalizeUrl(...)
```

### WR-03: Magic number `6` in smoke-test abort guard is not derivable from defined constants

**File:** `smoke-test-scraper.js:107`
**Issue:** `if (sample.length < 6)` uses a number that is not obviously derived from `SUCCESS_THRESHOLD` (5), `SAMPLE_RSS` (5), `SAMPLE_DOM` (4), or `SAMPLE_NOT_FOUND` (1). A reader must mentally work out why 6 is the right threshold. If `SUCCESS_THRESHOLD` is ever raised, this guard will not be updated alongside it.

**Fix:**
```js
const MINIMUM_SAMPLE_SIZE = SUCCESS_THRESHOLD + 1; // need at least one above threshold to be meaningful
// ...
if (sample.length < MINIMUM_SAMPLE_SIZE) {
```

## Info

### IN-01: Tier extractors silently swallow all errors — "no articles" and "fetch failed" are indistinguishable

**File:** `scrape-news-articles.js:99, 141`
**Issue:** Both `scrapeRssFeed` and `scrapeNewsPageDom` catch all errors and return `[]` with no logging. The scrape summary will show `RSS=0` or `DOM=0` whether the page was genuinely empty or the fetch timed out / threw. `scrapeGoogleNewsRss` correctly returns `null` on error (used for the circuit breaker), but the other two tiers provide no signal. This makes debugging low-yield runs harder. Consider logging the error at `[WARN]` level before returning `[]`.

**Fix (minimal):**
```js
} catch (err) {
  console.warn(`  [WARN] RSS fetch failed for ${rssFeedUrl}: ${err.message}`);
  return [];
}
```

### IN-02: Year-based URL regex `202[0-9]` stops matching in 2030

**File:** `scrape-news-articles.js:112`
**Issue:** The DOM article regex `/(202[0-9]\/\d{2}|article|post|news\/[a-z]|release|story|press)/i` will miss date-based URL paths for years 2030 and beyond. Not an immediate concern, but worth making future-proof.

**Fix:**
```js
const articleRegex = /\/(20\d{2}\/\d{2}|article|post|news\/[a-z]|release|story|press)/i;
```

### IN-03: `skipped` count in `insertArticles` may be inaccurate when DB returns partial data

**File:** `scrape-news-articles.js:191`
**Issue:** `skipped` is computed as `rows.length - inserted`. With `ignoreDuplicates: true`, Supabase only returns rows that were actually inserted (not duplicates). This is correct for the normal case. However, if the DB truncates the response for any reason (e.g., RLS policy silently filtering rows, or a partial-success scenario), `skipped` will be overstated. This is a minor edge case, not a crash risk, but the log output could be misleading.

No code change required — just worth being aware of when diagnosing "unexpected skipped counts" in run logs.

---

_Reviewed: 2026-05-07_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
