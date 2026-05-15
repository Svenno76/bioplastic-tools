# Phase 2: News Page Discovery — Context

**Gathered:** 2026-05-04
**Status:** Ready for planning

<domain>
## Phase Boundary

One-time discovery run across all 182 companies in Supabase. For each company, find and store:
- Their news/press/blog page URL
- Their RSS feed URL (native or RSSHub-generated)
- Their LinkedIn company page URL

Results stored in Supabase so Phase 3 (daily scraper) can read a clean list of sources to poll.
This phase does NOT scrape article content — it only discovers and catalogs source URLs.

</domain>

<decisions>
## Implementation Decisions

### Tool Stack
- **D-01:** Playwright — primary discovery tool. Visit each company homepage, find news/press/blog page URL by scanning nav links and trying common paths (/news, /press, /newsroom, /blog, /press-releases, /media).
- **D-02:** ~~RSSHub (self-hosted via Docker) — generate RSS feeds for company news pages that don't have a native RSS feed.~~ **[REVISED 2026-05-05, user decision Q1=A]** Phase 2 stores `news_page_url` only. RSS-Bridge / RSSHub setup and per-company feed generation is deferred to Phase 3. This keeps Phase 2 focused on URL discovery.
- **D-03:** stickerdaniel/linkedin-mcp-server — browser-based MCP server using the user's own LinkedIn session. Used to find the LinkedIn company page URL for each company. Low volume (few lookups/day) to stay within safe usage limits.
- **D-04:** Firecrawl MCP (free tier, 500 credits/month) — fallback scraper for JS-heavy company sites where Playwright struggles to find nav links.

### What We Discover Per Company
- **D-05:** Three source types to discover: (1) news page URL, (2) RSS feed URL, (3) LinkedIn company page URL.
- **D-06:** Twitter/X excluded from this phase — no viable free programmatic access. Can be added later if X API becomes affordable.
- **D-07:** Google News / Firecrawl search is NOT a per-company source discovered here — it's a global search run in Phase 3, not tied to a stored URL.

### Storage
- **D-08:** Add three columns to the existing `companies` table in Supabase:
  - `news_page_url TEXT` — URL of company's news/press/blog page
  - `rss_feed_url TEXT` — native RSS feed URL or RSSHub-generated URL
  - `linkedin_url TEXT` — LinkedIn company page URL
- **D-09:** Single source per company (not a separate sources table) — keeps Phase 3 simple. One news page, one RSS feed, one LinkedIn page per company.
- **D-10:** Add `discovery_status TEXT` column — values: `pending`, `found`, `not_found`, `manual_review`. Allows resuming a partial run and identifying companies needing manual attention.

### Discovery Strategy
- **D-11:** Combined approach — heuristic path guessing first (fast HTTP check on /news, /press, /newsroom etc.), then homepage Playwright crawl if heuristics fail. Minimizes full browser loads.
- **D-12:** RSS detection — after finding news page URL, check for `<link rel="alternate" type="application/rss+xml">` in page HTML. **[REVISED 2026-05-05, user decision Q1=A]** If no native RSS found, store `rss_feed_url = null`. Do NOT generate a RSSHub URL in Phase 2 — that is Phase 3 scope.
- **D-13:** Coverage target — 60% of companies having a discoverable news page is success. Many small/early-stage companies won't have a dedicated news page.

### Failure Handling
- **D-14:** Companies with no discoverable news page → set `discovery_status = 'not_found'`. Phase 3 will skip them. No manual review required — the Firecrawl search fallback in Phase 3 still covers them via Google News.
- **D-15:** Discovery run must be resumable — script checks `discovery_status` before processing each company, skips already-processed ones. Allows safe re-runs.

### Apollo.io
- **D-16:** Apollo.io explicitly excluded — it's a paid work tool (Sulzer), not available for this private project.

### Publora
- **D-17:** Publora excluded from this phase — it's for publishing AI-written stories (Phase 4+), not for discovery or scraping.

### Claude's Discretion
- Concurrency level for Playwright runs (parallel vs. sequential, rate limiting delays)
- Exact list of heuristic paths to try
- RSSHub deployment approach (local Docker vs. Railway.app free tier)
- Error retry logic and timeout values

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Tools & Libraries
- `https://github.com/stickerdaniel/linkedin-mcp-server` — LinkedIn MCP server (browser automation). Read setup instructions before planning LinkedIn discovery task.
- `https://github.com/richardwooding/feed-mcp` — RSS feed MCP server for Phase 3 (reference for how RSS feeds will be consumed downstream).
- `https://github.com/RSS-Bridge/rss-bridge` — RSS-Bridge (alternative to RSSHub for generating RSS from webpages).
- `https://docs.firecrawl.dev/mcp-server` — Firecrawl MCP server docs. Free tier: 500 credits/month.
- `https://rsshub.app/` — RSSHub documentation. Self-hosted via Docker.

### Project Files
- `.planning/phases/01-supabase-setup/schema.sql` — Existing schema. New columns must be added via ALTER TABLE, not schema recreation.
- `~/Claude/.env` — Supabase credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY already set).
- `~/Claude/scrape-social-profiles.js` — Existing Playwright scraper. Reuse the browser setup, page navigation, and error handling patterns.
- `~/Claude/companies.json` — All 182 companies with name + url fields.

No external specs beyond the above — requirements fully captured in decisions above.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `scrape-social-profiles.js`: Full Playwright browser setup, company iteration loop, Supabase update pattern, timeout handling, error recovery per company. Reuse ~80% of this file — just change what's extracted.
- `~/Claude/.env`: Supabase URL + service role key already configured.
- `companies.json`: 182 companies ready to iterate — or query directly from Supabase.

### Established Patterns
- Supabase updates: `supabase.from('companies').update({...}).eq('url', url)` — URL is the unique key.
- Playwright: `page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 })` with try/catch per company.
- Progress logging: per-company console output with running totals.

### Integration Points
- Supabase `companies` table — needs 4 new columns added before script runs (news_page_url, rss_feed_url, linkedin_url, discovery_status).
- stickerdaniel LinkedIn MCP — runs as a separate MCP server, invoked for LinkedIn lookups. Needs to be installed and configured before use.
- Firecrawl MCP — `npx -y firecrawl-mcp`, requires FIRECRAWL_API_KEY env var (free tier key from firecrawl.dev).

</code_context>

<specifics>
## Specific Ideas

- RSSHub can be deployed free on Railway.app if local Docker isn't preferred.
- Google News RSS (`https://news.google.com/rss/search?q="COMPANY+NAME"`) is a free fallback for companies with no news page — but this is Phase 3 scope, not Phase 2.
- The existing `scrape-social-profiles.js` already has the LinkedIn/Twitter extraction pattern — the linkedin_url column may partially already exist from prior work.

</specifics>

<deferred>
## Deferred Ideas

- **Twitter/X posts** — No free programmatic access. Deferred until X API has a free tier or an alternative emerges.
- **Multiple news sources per company** — User may want to store both a /news page AND a /press-releases page. Deferred to Phase 3 if single source proves insufficient.
- **Publora social publishing** — Phase 4+ scope.
- **Google News per company** — Phase 3 scope (daily search, not a stored URL).
- **Social media columns (linkedin_profile, twitter_profile, rss_feed)** — From prior Phase 2 work (social media scraper). These may already exist in DB. Planner should check and reuse if present.

</deferred>

---

*Phase: 02-news-page-discovery*
*Context gathered: 2026-05-04*
