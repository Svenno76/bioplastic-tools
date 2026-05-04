# Phase 2: News Page Discovery — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-04
**Phase:** 02-news-page-discovery
**Areas discussed:** Tool stack, What counts as a news source, Storage structure, Failure handling, LinkedIn access, RSS generation, Firecrawl

---

## Discovery Approach

| Option | Description | Selected |
|--------|-------------|----------|
| Heuristics only | Fast HTTP checks on common paths | |
| Homepage crawl only | Always load with Playwright | |
| Combined (heuristics first, then crawl) | Try paths first, fall back to Playwright | ✓ |

**User's choice:** Combined approach
**Notes:** Reuse existing scrape-social-profiles.js infrastructure

---

## What Counts as a News Source

| Option | Description | Selected |
|--------|-------------|----------|
| News/press pages only | Strict definition | |
| News + blogs + RSS + LinkedIn | Multi-source | ✓ |
| News + Google only | Skip social | |

**User's choice:** Multi-source — news pages, RSS feeds, LinkedIn posts, Google News
**Notes:** Twitter/X excluded (no free API). Google News handled in Phase 3 as search, not stored URL.

---

## LinkedIn Access

| Option | Description | Selected |
|--------|-------------|----------|
| Apollo.io | Already connected | Rejected — paid work tool, private project |
| stickerdaniel/linkedin-mcp-server | Browser automation, user's own session | ✓ |
| Official LinkedIn API | Requires partner approval | |
| Skip LinkedIn | News pages + Google only | |

**User's choice:** stickerdaniel/linkedin-mcp-server
**Notes:** Low volume = low ban risk. Legal per hiQ case even if against ToS.

---

## RSS Generation for Pages Without Native RSS

| Option | Description | Selected |
|--------|-------------|----------|
| Playwright scrape HTML | Already available | Fallback |
| RSSHub (self-hosted) | Converts any webpage to RSS | ✓ |
| RSS-Bridge | Similar to RSSHub | Alternative |
| feed-mcp | Reads existing RSS feeds | Used in Phase 3 |

**User's choice:** RSSHub self-hosted via Docker
**Notes:** Makes Phase 3 RSS-first, which is simpler and more reliable than HTML scraping.

---

## Firecrawl

| Option | Description | Selected |
|--------|-------------|----------|
| Use Firecrawl MCP | Official MCP, 500 credits/month free | ✓ |
| Skip Firecrawl | Playwright handles all scraping | |

**User's choice:** Include Firecrawl as fallback scraper for JS-heavy sites
**Notes:** Free tier sufficient for Phase 2 discovery. Phase 3 should prefer RSS to avoid credit limits.

---

## Storage Structure

| Option | Description | Selected |
|--------|-------------|----------|
| Columns on companies table | Simple, one source per company | ✓ |
| Separate sources table | Multiple sources per company | Deferred |

**User's choice:** Add columns to companies table (news_page_url, rss_feed_url, linkedin_url, discovery_status)

---

## Failure Handling

**User's choice:** Set discovery_status = 'not_found', skip in Phase 3. Firecrawl search covers these companies via Google News fallback.

---

## Publora

**Clarification during discussion:** Publora is a publishing tool only (posts TO social media). Not for scraping/monitoring. Confirmed for Phase 4+ (publishing AI-written stories to LinkedIn/X).

---

## Claude's Discretion

- Concurrency and rate limiting in Playwright runs
- Exact heuristic path list to try
- RSSHub deployment (local Docker vs. Railway.app)
- Retry logic and timeouts

## Deferred Ideas

- Twitter/X posts — no free API
- Multiple news sources per company
- Publora publishing — Phase 4+
- Google News per company — Phase 3 daily search
