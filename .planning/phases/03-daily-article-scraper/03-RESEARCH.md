# Phase 3: Daily Article Scraper — Research

**Researched:** 2026-05-07
**Domain:** RSS parsing, HTML article extraction, Supabase schema, URL deduplication, Node.js scraping
**Confidence:** HIGH (findings verified against live npm registry, live Google News RSS, existing codebase)

---

## Summary

Phase 3 builds a scraper that runs daily against 134 company news pages discovered in Phase 2, extracts new articles, and stores them in Supabase. The key design insight is a **three-tier extraction strategy**: RSS first (fast, structured, no browser needed) for the ~20+ companies with `rss_feed_url`, then Playwright DOM extraction for companies with only `news_page_url`, then Google News RSS search as a fallback for both tiers when results are thin or a page is down.

The existing `news` table in Supabase already has all the columns needed for article storage (url UNIQUE, title, published_at, summary, full_content, source_url, company TEXT[], change_status). Phase 3 does NOT need to create a new `scraped_articles` table — it populates the existing `news` table. The `change_status` column (values: `new`, `updated`, `unchanged`) directly serves as Phase 4's trigger: Claude processes rows where `change_status = 'new'`.

The critical ESM/CJS compatibility issue that bit Phase 2 (`p-limit` requires `.default` destructuring) recurs here: `@extractus/article-extractor` is an ESM-only package (type: "module"). Use `await import()` dynamic import inside an async function to consume it from a CommonJS script, matching the established Phase 2 workaround pattern.

**Primary recommendation:** Extend `discover-news-pages.js` patterns to build `scrape-articles.js`. RSS via `rss-parser` (CJS-compatible), Playwright DOM extraction reusing existing browser scaffolding, Google News RSS as company-level fallback. Store to the existing `news` table. Dedup by normalized URL. Mark new rows with `change_status = 'new'` for Phase 4.

---

## User Constraints (from Phase 2 CONTEXT.md — applicable decisions)

### Locked Decisions (carried forward from Phase 2)
- **D-01:** Playwright is the primary scraping tool
- **D-04:** Firecrawl is a fallback — skip gracefully if `FIRECRAWL_API_KEY` is absent (confirmed absent in `.env.local`)
- **D-07:** Google News / Firecrawl search is a **global search run in Phase 3**, covering companies with no `news_page_url`
- **D-14:** Companies with `discovery_status = 'not_found'` are skipped by direct scrape but can be covered by Google News fallback

### Phase 3 Discretion Areas
- Whether to reuse the existing `news` table or create `scraped_articles`
- RSS parser library choice
- Content storage depth (summary-only vs full text)
- Date parsing strategy
- Concurrency and rate limiting settings
- URL normalization rules

---

## Schema Decision: Reuse `news` Table (Not Create `scraped_articles`)

[VERIFIED: schema.sql read in this session]

The existing `news` table has:

```sql
CREATE TABLE news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,          -- primary dedup key
  published_at TIMESTAMPTZ,
  summary TEXT,
  full_content TEXT,
  source_url TEXT,                   -- maps to: company news_page_url
  source_name TEXT,                  -- maps to: company name
  category TEXT,
  company TEXT[],                    -- maps to: [company.name]
  company_type TEXT,
  tags TEXT[],
  change_status TEXT DEFAULT 'new' CHECK (change_status IN ('new', 'updated', 'unchanged')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

**This table is the correct target.** It already has:
- `url UNIQUE` — deduplication key, enforced at DB level
- `change_status = 'new'` as default — Phase 4 trigger mechanism built in
- `source_url` — store the company's news page URL
- `source_name` — store the company name
- `company TEXT[]` — store `[company.name]` for Phase 4 filtering
- Indexes on url, published_at, change_status already created

**No migration needed** — the table exists. Phase 3 just needs to INSERT into it. On conflict (duplicate URL), do nothing (`ON CONFLICT (url) DO NOTHING` via Supabase upsert).

**Missing column that IS needed:** The `news` table has no `company_id` foreign key. This is acceptable for Phase 3 — store company name as text in `source_name` and `company[]`. A FK can be added in a future phase if needed.

---

## Standard Stack

### Core Libraries

| Library | Version | Purpose | Why Standard | CJS Compatible |
|---------|---------|---------|--------------|----------------|
| `rss-parser` | 3.13.0 | Parse RSS/Atom feeds into JS objects | Zero-config, battle-tested, no external deps | YES (no `type` field = CJS) |
| `playwright` | 1.59.1 | Browser automation for JS-heavy news pages | Already installed, already used in Phase 2 | YES (already used) |
| `@supabase/supabase-js` | ^2.103.0 | DB inserts, dedup via upsert | Already installed | YES (already used) |
| `p-limit` | 4.0.0 | Concurrency cap | Already installed, Phase 2 pattern | YES (use `.default` destructure) |
| `dotenv` | ^17.3.1 | Load `.env.local` | Already installed | YES |
| `fast-xml-parser` | 5.7.3 | Fallback XML parsing if rss-parser fails | Has both CJS and ESM exports | YES (require CJS build) |

[VERIFIED: npm view for all packages above, 2026-05-07]

### Supporting Libraries (to install)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `cheerio` | 1.2.0 | Fast server-side HTML DOM parsing | Extract article links from news page HTML without Playwright |
| `chrono-node` | 2.9.1 | Natural language date parsing | Parse ambiguous dates like "3 days ago", "April 2026" |

[VERIFIED: npm view, 2026-05-07]

**Do NOT install:**
- `@extractus/article-extractor` (8.1.0) — ESM-only (`type: "module"`). Can be used via `await import()` dynamic import, but adds complexity without clear benefit over cheerio + Playwright for this use case. [VERIFIED: npm view exports]
- `@mozilla/readability` (0.6.0) — also ESM-only in current form. Same issue.

### Installation

```bash
npm install cheerio chrono-node
```

(All other dependencies already installed from Phase 1 and 2)

**Version verification:**
```bash
npm view rss-parser version    # 3.13.0
npm view cheerio version       # 1.2.0
npm view chrono-node version   # 2.9.1
```

---

## Architecture Patterns

### Recommended Project Structure

```
scrape-articles.js            # Main script (root, matches Phase 2 pattern)
.planning/phases/03-daily-article-scraper/
  scrape-report.json          # Run stats: timestamp, companies scraped, articles found/new/skipped
```

### Three-Tier Extraction Strategy

**For companies WITH `rss_feed_url`** (~20+ companies):
1. Fetch RSS via `rss-parser.parseURL(rss_feed_url)`
2. Map items to article objects: `{ title, url: item.link, published_at: item.pubDate, summary: item.contentSnippet }`
3. Normalize URL, insert to `news` table

**For companies WITH `news_page_url` but no RSS**:
1. Use Playwright to load `news_page_url`
2. Extract article links via DOM: `page.evaluate()` scanning `<a>` tags that look like article links (path contains year, `/article/`, `/post/`, date pattern)
3. For each candidate link, try to extract title and date from the article link's anchor text or `<time>` element sibling
4. Brief article fetch (Playwright or `fetch()` + cheerio) to get `<article>` content for summary

**For companies with `discovery_status = 'not_found'`** (48 companies):
1. Google News RSS fallback: `https://news.google.com/rss/search?q="COMPANY_NAME"&hl=en-US&gl=US&ceid=US:en`
2. Parse with `rss-parser` — RSS format is valid and parseable
3. Important caveat: Google News article links (`CBMi...` encoded URLs) do NOT redirect to source articles via simple HTTP. Store the `news.google.com` URL as the article URL for dedup purposes. Phase 4 (Claude) can use the title + description without visiting the article.

[VERIFIED: Live test of Google News RSS feed and link resolution behavior, 2026-05-07]

### Pattern: RSS Parsing (CJS)

```javascript
// Source: rss-parser readme + npm package (CJS-compatible, no .default needed)
const Parser = require('rss-parser');
const parser = new Parser({
  timeout: 10000,
  headers: { 'User-Agent': 'Bioplasticsportal-NewsBot/1.0; +https://bioplasticsportal.com' }
});

async function scrapeRssFeed(rssFeedUrl) {
  try {
    const feed = await parser.parseURL(rssFeedUrl);
    return feed.items.map(item => ({
      title: item.title?.trim() || null,
      url: normalizeUrl(item.link),
      published_at: item.pubDate ? new Date(item.pubDate).toISOString() : null,
      summary: item.contentSnippet?.slice(0, 500) || null,
      source_url: rssFeedUrl
    })).filter(a => a.url && a.title);
  } catch (err) {
    return []; // RSS unavailable — fall through to Playwright tier
  }
}
```

### Pattern: Playwright DOM Article Extraction

```javascript
// Reuse browser from discover-news-pages.js (same browser.newPage pattern)
async function scrapeNewsPageDOM(browser, newsPageUrl, companyBaseUrl) {
  const page = await browser.newPage({ userAgent: USER_AGENT });
  page.setDefaultTimeout(12000);
  try {
    await page.goto(newsPageUrl, { waitUntil: 'domcontentloaded', timeout: 12000 });
    const articles = await page.evaluate((baseUrl) => {
      // Look for article link patterns: contains year (2024/2025/2026), /article/, /news/, /post/
      const links = Array.from(document.querySelectorAll('a[href]'));
      const seen = new Set();
      const results = [];
      const articlePattern = /\/(202[0-9]\/\d{2}|article|post|news\/[a-z]|release|story)/i;
      for (const link of links) {
        const href = link.href;
        if (!href || seen.has(href)) continue;
        if (!articlePattern.test(href)) continue;
        if (href.includes('#') && !href.includes('/news/')) continue;
        seen.add(href);
        // Title: use link text, or nearest heading, or aria-label
        const title = (link.textContent?.trim() || link.getAttribute('aria-label') || '').slice(0, 200);
        if (title.length < 10) continue; // Skip nav links with no real text
        // Date: look for time element nearby
        const timeEl = link.closest('article,li,div')?.querySelector('time');
        const dateStr = timeEl?.getAttribute('datetime') || timeEl?.textContent?.trim() || null;
        results.push({ url: href, title, dateStr });
      }
      return results.slice(0, 30); // Cap at 30 candidates per page
    }, companyBaseUrl);
    return articles;
  } catch { return []; }
  finally { await page.close(); }
}
```

### Pattern: URL Normalization

```javascript
// Normalize URLs for deduplication:
// 1. Remove trailing slash
// 2. Remove utm_* query params
// 3. Lowercase scheme and host
// 4. Remove fragment (#)
function normalizeUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    u.hash = ''; // remove fragment
    // Remove tracking params
    for (const key of [...u.searchParams.keys()]) {
      if (key.startsWith('utm_') || key === 'ref' || key === 'src') {
        u.searchParams.delete(key);
      }
    }
    let url = u.toString();
    if (url.endsWith('/')) url = url.slice(0, -1); // remove trailing slash
    return url.toLowerCase().replace(/^http:/, 'https:'); // normalize to https
  } catch { return rawUrl; } // malformed URL — keep as-is
}
```

### Pattern: Supabase Upsert with Change Detection

```javascript
// Use upsert with onConflict: 'url' to skip duplicates
// change_status defaults to 'new' on INSERT — Phase 4 trigger
async function upsertArticle(article) {
  const { error } = await supabase
    .from('news')
    .upsert({
      title: article.title,
      url: article.url,             // UNIQUE constraint — dedup key
      published_at: article.published_at,
      summary: article.summary,
      source_url: article.source_url,
      source_name: article.source_name,
      company: [article.source_name],
      // change_status defaults to 'new' — do NOT set it here
      // Phase 4 will read WHERE change_status = 'new'
      // Phase 4 will then set change_status = 'updated' or 'unchanged' after processing
    }, {
      onConflict: 'url',
      ignoreDuplicates: true         // skip if URL already exists
    });
  return error;
}
```

### Pattern: Date Parsing with Fallback Chain

```javascript
const chrono = require('chrono-node');

function parseDate(rawDate) {
  if (!rawDate) return null;
  // 1. Standard ISO format (most RSS feeds)
  const iso = new Date(rawDate);
  if (!isNaN(iso.getTime())) return iso.toISOString();
  // 2. Natural language fallback (chrono-node)
  const parsed = chrono.parseDate(rawDate, new Date(), { forwardDate: false });
  if (parsed) return parsed.toISOString();
  // 3. Give up — store null, Phase 4 Claude can infer from context
  return null;
}
```

### Anti-Patterns to Avoid

- **Do not store `change_status = 'new'` explicitly on insert.** The DB default handles it. Setting it manually on every insert would overwrite a row that Phase 4 already marked `'updated'` if the URL conflict is somehow not caught.
- **Do not launch a new Playwright browser per company.** One shared browser instance, new pages per company. Close the page in a `finally` block (same as Phase 2).
- **Do not attempt to resolve Google News `CBMi...` encoded URLs.** Following them requires JavaScript execution and Google authentication. Store the google.com URL as-is. [VERIFIED: live test]
- **Do not use `@extractus/article-extractor` with `require()`.** It is ESM-only (type: "module"). Either use `await import()` dynamic import or avoid it entirely in favor of cheerio + Playwright DOM extraction. [VERIFIED: npm view exports]
- **Do not strip all query params from URLs.** Some article URLs use `?id=123` or `?p=456` as the primary key. Only strip known tracking params (utm_*, ref, src).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| RSS XML parsing | Custom XML parser | `rss-parser` | Handles RSS 2.0, Atom, edge cases like CDATA, missing tags |
| Date parsing | Regex date extractor | `new Date()` + `chrono-node` fallback | "3 days ago", "April 14", locale formats all work |
| HTML parsing | String regex | `cheerio` | Malformed HTML, nested elements, encoding issues |
| Deduplication | In-memory Set | Supabase UNIQUE constraint + upsert | Survives restarts, handles concurrency, zero custom code |

**Key insight:** URL deduplication at the database level is more reliable than any in-memory check. The `url UNIQUE` constraint on the `news` table enforces it even if the script is run twice simultaneously.

---

## Common Pitfalls

### Pitfall 1: p-limit ESM/CJS Bridge
**What goes wrong:** `const pLimit = require('p-limit')` gives a non-function because the CJS-to-ESM bridge wraps the default export.
**Why it happens:** p-limit v4+ is ESM-only, accessed via a compatibility shim.
**How to avoid:** `const { default: pLimit } = require('p-limit');` — exactly as done in `discover-news-pages.js`.
**Warning signs:** `TypeError: pLimit is not a function` at runtime.

[VERIFIED: discover-news-pages.js line 7, Phase 2 deviation notes]

### Pitfall 2: Playwright Browser Not Installed
**What goes wrong:** `chromium.launch()` throws "Executable doesn't exist at ...".
**Why it happens:** `npm install playwright` installs the API but not the browser binaries.
**How to avoid:** Run `npx playwright install chromium` before first run. This was already needed in Phase 2.
**Warning signs:** Error message mentions "Executable doesn't exist".

[VERIFIED: Phase 2 02-02-SUMMARY.md deviation note]

### Pitfall 3: rss-parser Timeout on Slow Feeds
**What goes wrong:** `parser.parseURL()` hangs indefinitely on a slow or non-responsive server.
**Why it happens:** rss-parser's default timeout is 60 seconds.
**How to avoid:** Pass `timeout: 10000` to the Parser constructor. Wrap in a `try/catch` — returns `[]` on failure.

[ASSUMED: based on rss-parser readme and general networking behavior]

### Pitfall 4: News Page Returns Article List Via JavaScript
**What goes wrong:** Playwright's `domcontentloaded` fires before articles are rendered.
**Why it happens:** Single-page apps (React, Vue) render article lists asynchronously.
**How to avoid:** For pages that return 0 articles on first attempt, retry with `waitUntil: 'networkidle'` (slower but catches JS-rendered content). Cap at 2 retries.

[ASSUMED: common SPA behavior, no specific company verified]

### Pitfall 5: Google News RSS Returns Non-Company Articles
**What goes wrong:** Searching `"Braskem"` returns articles mentioning Braskem by competitors, analysts, or in unrelated contexts.
**Why it happens:** Google News is keyword search, not a curated company feed.
**How to avoid:** Accept this as a feature — broad coverage is fine. Phase 4 (Claude) can filter relevance. Do not try to pre-filter Google News results programmatically.

[ASSUMED: based on observed RSS results in live test]

### Pitfall 6: URL Normalization Strips Meaningful Params
**What goes wrong:** Two different articles have the same path but different `?id=` params. Stripping all params makes them the same URL, causing one to be dropped as a duplicate.
**Why it happens:** Some CMS systems use URL params as the primary article identifier.
**How to avoid:** Strip ONLY known tracking params (utm_*, ref, src, fbclid, gclid). Preserve all other params.

### Pitfall 7: `null` published_at Causes Sort Issues
**What goes wrong:** Articles with `published_at = null` sort incorrectly, and Phase 4 can't determine recency.
**Why it happens:** Many company news pages omit machine-readable dates.
**How to avoid:** Fall back to `scraped_at` (created_at) when published_at is null. Phase 4 should treat `published_at IS NULL` as "recently discovered" — use `created_at` for recency check.

[ASSUMED: common pattern in news scrapers]

### Pitfall 8: Same Article at Multiple URLs
**What goes wrong:** `https://company.com/news/article-slug` and `https://company.com/news/article-slug/` (trailing slash) insert as two separate rows.
**Why it happens:** Web servers often serve the same content at both URLs.
**How to avoid:** The URL normalization function removes trailing slashes before insert. This is already covered by the `normalizeUrl()` pattern above.

---

## Content Storage Decision

**Store summary (first 500 chars), not full content.**

Rationale:
- The `news` table has both `summary TEXT` and `full_content TEXT` columns.
- For Phase 4, Claude needs enough context to write a story. A 500-char summary + title + company name is sufficient.
- Full page scraping (Playwright + content extraction) would double the run time and hit rate limits faster.
- **Exception:** If `rss-parser` returns `item.content` (full article content from RSS feed), store it in `full_content`. RSS feeds that include full content do so intentionally.

```javascript
// RSS items: contentSnippet is the stripped text of description
// item.content may contain full HTML if the feed provides it
{
  summary: item.contentSnippet?.slice(0, 500) || null,
  full_content: item.content?.length > 500 ? item.content.slice(0, 10000) : null
}
```

---

## Batching and Rate Limiting

**Concurrency:** 3 (same as Phase 2) for Playwright. RSS fetching can run at higher concurrency (up to 10) since it uses `fetch()`, not browser pages.

```javascript
const PLAYWRIGHT_CONCURRENCY = 3;  // Browser pages
const RSS_CONCURRENCY = 8;         // Simple HTTP fetches
const DELAY_BETWEEN_COMPANIES_MS = 500; // 500ms between companies after each fetch
```

**Daily run behavior:**
- Script runs all 134 companies + 48 Google News fallbacks = 182 total
- At CONCURRENCY=3 + 500ms delay: estimated 15-25 minutes for a full run
- Rate limiting: 500ms delay is respectful; no company gets more than 1 request per day

---

## Scrape Failure Handling

**Track scrape failures without invalidating the source URL:**

Add a `scrape_status` approach at the per-run report level (not in the DB). The `news` table should not be polluted with per-company scrape state — that belongs in the `companies` table if needed.

For Phase 3, keep it simple:
- If scraping a company fails (timeout, 404, exception): log to console, include in `scrape-report.json` error list, continue to next company.
- Do NOT update `companies.discovery_status` to `'not_found'` on a single scrape failure. A news page going down temporarily is not the same as not having a news page.
- A company's `news_page_url` is only invalidated if it returns 404 on 3 consecutive daily runs — that logic belongs in Phase 5 monitoring, not Phase 3.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Script runtime | YES | v20.20.2 | — |
| Playwright (API) | Browser automation | YES | 1.59.1 | — |
| Chromium browser | Playwright | YES | chromium-1217 | Run `npx playwright install chromium` |
| @supabase/supabase-js | DB inserts | YES | installed | — |
| p-limit | Concurrency | YES | 4.0.0 | — |
| SUPABASE_URL | DB connection | YES | in `.env.local` | — |
| SUPABASE_SERVICE_ROLE_KEY | DB auth | YES | in `.env.local` | — |
| FIRECRAWL_API_KEY | Firecrawl fallback | NO | absent | Skip Firecrawl tier gracefully |
| rss-parser | RSS parsing | NO | not installed | `npm install rss-parser` |
| cheerio | HTML parsing | NO | not installed | `npm install cheerio` |
| chrono-node | Date parsing | NO | not installed | `npm install chrono-node` |

[VERIFIED: `ls node_modules`, `cat .env.local`, `ls ~/.cache/ms-playwright/`, 2026-05-07]

**Missing dependencies with no fallback:**
- `rss-parser`, `cheerio`, `chrono-node` — must be installed before running. One-line fix: `npm install rss-parser cheerio chrono-node`.

---

## Google News RSS: Key Facts

[VERIFIED: live RSS fetch and link resolution test, 2026-05-07]

1. **URL pattern:** `https://news.google.com/rss/search?q="COMPANY+NAME"&hl=en-US&gl=US&ceid=US:en`
2. **Returns:** Valid RSS XML with `<item>` entries including `<title>`, `<link>`, `<pubDate>`, `<description>`
3. **Article links:** Encoded as `https://news.google.com/rss/articles/CBMi...` — these are NOT direct article URLs and do NOT follow HTTP redirects to the source
4. **Dedup key:** Use the full `CBMi...` URL as-is. It is stable per article.
5. **Freshness:** pubDate reflects when Google indexed the article — usually within hours of publication
6. **Rate limiting:** No documented rate limit for RSS, but treat as a courtesy resource. One search per company per day is safe.
7. **Copyright notice in feed:** "This XML feed is made available solely for the purpose of rendering Google News results within a personal feed reader for personal, non-commercial use." — this is fair use for a personal research project.

---

## Validation Architecture

`workflow.nyquist_validation` is not set to `false` in config.json — validation section is required.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Node.js built-in `assert` + manual smoke checks (no test framework installed) |
| Config file | none — use `node --test` (Node.js 20 built-in test runner) |
| Quick run command | `node --test scrape-articles.test.js` |
| Full suite command | `node --test scrape-articles.test.js` |

### Phase Requirements to Test Map

| Behavior | Test Type | Automated Command | Notes |
|----------|-----------|-------------------|-------|
| RSS parser returns article list from valid feed | Unit | `node --test scrape-articles.test.js` | Test against Carbios public RSS feed (verified active) |
| URL normalization strips trailing slash and utm params | Unit | `node --test scrape-articles.test.js` | Pure function, no network |
| Date parsing handles ISO, RFC, and natural language | Unit | `node --test scrape-articles.test.js` | Pure function, no network |
| Duplicate URL rejected by Supabase upsert | Integration | Manual: run script twice, count rows | Expected: row count unchanged second run |
| Google News RSS returns parseable feed for a known company | Smoke | `node smoke-test-scraper.js` | Live network test, ~10s |
| Playwright extracts at least 1 article from Novamont news page | Smoke | `node smoke-test-scraper.js` | Live browser test, ~20s |
| `change_status = 'new'` is set on freshly inserted rows | Integration | Manual: query Supabase after first run | `SELECT change_status, count(*) FROM news GROUP BY 1` |
| Script completes without unhandled exceptions | Smoke | `node scrape-articles.js 2>&1 | tail -20` | Watch for `[EXCEPTION]` lines |

### Wave 0 Test Gaps

- [ ] `scrape-articles.test.js` — covers URL normalization, date parsing, RSS feed parsing (unit tests)
- [ ] `smoke-test-scraper.js` — covers live RSS fetch + Playwright + Google News (3 live checks, ~30s)

*(Test framework: Node.js 20 built-in `node --test` — already available, no install needed)*

---

## Open Questions

1. **Company ID foreign key in `news` table**
   - What we know: `news` table stores company as `TEXT[]` not a FK to `companies.id`
   - What's unclear: Phase 4 may need to join `news` to `companies` to get company metadata (website, LinkedIn)
   - Recommendation: For Phase 3, store `source_name` and `company = [source_name]`. Phase 4 can look up the company by name. Add FK in Phase 5 if needed.

2. **Article "freshness" cutoff**
   - What we know: Daily run fetches all articles from news pages. Many pages show 12+ months of history.
   - What's unclear: Should Phase 3 insert ALL articles it finds (including 2023 articles), or only articles from the last N days?
   - Recommendation: On first run, insert all articles found but DON'T mark articles older than 14 days as `change_status = 'new'`. Set them to `'unchanged'` immediately so Phase 4 doesn't process stale history. For subsequent daily runs, all new articles will naturally be recent.
   - [ASSUMED: this logic is not yet decided — needs planner decision]

3. **Firecrawl API key availability**
   - What we know: `FIRECRAWL_API_KEY` is absent from `.env.local`. The free tier gives 500 credits/month.
   - What's unclear: Will the user add a Firecrawl key for Phase 3?
   - Recommendation: Build Firecrawl as an optional 3rd tier (skip gracefully if key absent), matching Phase 2 pattern. The script should work fully without it.

4. **RSS feed for 48 "not_found" companies vs. Google News**
   - What we know: 48 companies have `discovery_status = 'not_found'`
   - What's unclear: Phase 2 CONTEXT.md D-14 says "Google News / Firecrawl search fallback in Phase 3 covers them" — but at what volume? 48 extra Google News queries per day?
   - Recommendation: Yes, include all 48 in the Google News fallback loop. 48 RSS fetches is negligible.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Google News RSS is not rate-limited for 182 company searches per day | Google News RSS section | Script could be throttled or blocked; mitigation: add delay between searches |
| A2 | `rss-parser` timeout is 60s by default (not configurable without constructor option) | Pitfall 3 | Could be different; mitigation: always pass explicit timeout |
| A3 | Playwright `domcontentloaded` misses JS-rendered article lists on some company sites | Pitfall 4 | May be more or less prevalent than expected; smoke test reveals actual extent |
| A4 | Old articles (>14 days) should be inserted as `change_status = 'unchanged'` on first run | Open Question 2 | If wrong, Phase 4 would process 134 companies' entire article history on first run — expensive |
| A5 | `rss-parser` correctly handles Atom feeds (not just RSS 2.0) | Standard Stack | If false, some companies with Atom feeds would return 0 articles |

---

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| Scrape full article HTML | Store summary + title only | 10x faster, lower storage, sufficient for AI writing |
| Custom dedup logic | DB UNIQUE constraint + upsert | Zero code, race-condition safe, survives restarts |
| Parse dates with regex | `new Date()` + chrono-node fallback | Handles "3 days ago", ISO, RFC 2822, custom formats |
| Sequential company processing | p-limit concurrency cap | 3x faster while remaining polite |

---

## Sources

### Primary (HIGH confidence)
- `discover-news-pages.js` in project root — established patterns for browser launch, p-limit usage, Supabase update, Firecrawl fallback
- `.planning/phases/01-supabase-setup/schema.sql` — verified `news` table structure and existing columns
- `npm view rss-parser`, `npm view cheerio`, `npm view chrono-node` — confirmed versions and CJS compatibility
- `npm view @extractus/article-extractor exports` — confirmed ESM-only, no CJS build
- Live Google News RSS fetch: `https://news.google.com/rss/search?q=BASF+bioplastics` — confirmed format, link encoding, pubDate structure
- Live Google News URL resolution test — confirmed CBMi URLs do NOT redirect to source articles
- `.env.local` — confirmed SUPABASE_URL, SERVICE_ROLE_KEY present; FIRECRAWL_API_KEY absent
- `~/.cache/ms-playwright/` — confirmed chromium-1217 installed

### Secondary (MEDIUM confidence)
- `npm view rss-parser readme` — rss-parser API usage patterns
- Phase 2 02-02-SUMMARY.md — Playwright browser not installed pitfall (documented from real run)
- Phase 2 discover-news-pages.js — p-limit `.default` destructure fix

### Tertiary (LOW confidence)
- A1-A5 in Assumptions Log — based on training knowledge, unverified in this session

---

## Metadata

**Confidence breakdown:**
- Schema decision (reuse `news` table): HIGH — verified against schema.sql
- Standard stack: HIGH — all versions verified via npm registry
- Architecture patterns: HIGH — adapted from working Phase 2 code
- Google News RSS behavior: HIGH — live-tested
- Pitfalls: MEDIUM — pitfalls 1-2 verified from Phase 2; pitfalls 3-8 assumed
- Content freshness logic (Open Question 2): LOW — user decision needed

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (npm package versions; Google News RSS format is stable)

---

## RESEARCH COMPLETE
