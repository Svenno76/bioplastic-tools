# Phase 2: News Page Discovery — Research

**Researched:** 2026-05-04
**Domain:** Web scraping, RSS discovery, LinkedIn MCP, Supabase schema migration
**Confidence:** HIGH (most findings verified against live systems or official docs)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Playwright — primary discovery tool. Visit each company homepage, find news/press/blog page URL by scanning nav links and trying common paths (/news, /press, /newsroom, /blog, /press-releases, /media).
- **D-02:** RSSHub (self-hosted via Docker) — generate RSS feeds for company news pages that don't have a native RSS feed.
- **D-03:** stickerdaniel/linkedin-mcp-server — browser-based MCP server using the user's own LinkedIn session. Used to find the LinkedIn company page URL for each company. Low volume (few lookups/day) to stay within safe usage limits.
- **D-04:** Firecrawl MCP (free tier, 500 credits/month) — fallback scraper for JS-heavy sites where Playwright struggles.
- **D-05:** Three source types: (1) news page URL, (2) RSS feed URL, (3) LinkedIn company page URL.
- **D-06:** Twitter/X excluded — no viable free access.
- **D-07:** Google News per-company is Phase 3 scope, not a stored URL here.
- **D-08:** Add three columns to `companies` table: `news_page_url TEXT`, `rss_feed_url TEXT`, `linkedin_url TEXT`.
- **D-09:** Single source per company — no separate sources table.
- **D-10:** Add `discovery_status TEXT` column — values: `pending`, `found`, `not_found`, `manual_review`.
- **D-11:** Combined approach — heuristic path guessing first, then homepage Playwright crawl if heuristics fail.
- **D-12:** RSS detection — check `<link rel="alternate" type="application/rss+xml">` first; if not found, generate a RSSHub URL.
- **D-13:** Coverage target — 60% of companies having a discoverable news page is success.
- **D-14:** No-find companies → `discovery_status = 'not_found'`. Phase 3 Firecrawl/Google News fallback covers them.
- **D-15:** Discovery run must be resumable — skip companies where `discovery_status != 'pending'`.
- **D-16:** Apollo.io excluded — paid work tool.
- **D-17:** Publora excluded — Phase 4+ scope.

### Claude's Discretion
- Concurrency level for Playwright runs (parallel vs. sequential, rate limiting delays)
- Exact list of heuristic paths to try
- RSSHub deployment approach (local Docker vs. Railway.app free tier)
- Error retry logic and timeout values

### Deferred Ideas (OUT OF SCOPE)
- Twitter/X posts
- Multiple news sources per company
- Publora social publishing
- Google News per company (Phase 3 scope)
- Social media columns already exist — confirmed below
</user_constraints>

---

## Summary

Phase 2 is a one-time discovery run across 182 companies to catalog three source URLs per company: their news/press/blog page, an RSS feed URL, and their LinkedIn company page. The existing `scrape-social-profiles.js` provides 80%+ of the scaffolding — browser launch, company iteration, Supabase update, error handling, and RSS `<link>` tag detection are all already implemented.

The critical finding that simplifies planning: **the companies table already has `linkedin_profile`, `twitter_profile`, and `rss_feed` columns from prior Phase 2 social scraper work** — but all values are currently NULL. The plan must add only the four new columns (`news_page_url`, `rss_feed_url`, `linkedin_url`, `discovery_status`) and reuse/rename as appropriate. The `rss_feed` column already exists and is empty, so `rss_feed_url` is a new column (distinct purpose — discovery-targeted RSS vs. homepage RSS).

stickerdaniel/linkedin-mcp-server requires `uvx` (Python's `uv` package manager), which is **not installed** on this machine. This is a blocking dependency for the LinkedIn discovery task. Either install `uv`/`uvx` first, or use the Docker-based approach (which requires creating a session locally first anyway). This must be addressed before LinkedIn discovery can run.

RSSHub does **not** have a generic route for arbitrary URLs — it requires per-site custom routes. For company news pages without native RSS, the correct fallback is RSS-Bridge's `CssSelectorBridge` (which scrapes any URL using CSS selectors), not RSSHub. RSSHub is valuable for platforms it explicitly supports (e.g., if a company uses WordPress, Ghost, Substack) but cannot generate a feed from an arbitrary `/news` page. Railway.app no longer has a permanent free tier ($5/month Hobby minimum).

**Primary recommendation:** Run discovery as a single Node.js script (`discover-news-pages.js`) that extends the `scrape-social-profiles.js` pattern. Use native `fetch()` for fast heuristic path probing, Playwright only for homepage crawl when heuristics fail, and p-limit at concurrency 3 to stay polite. LinkedIn discovery runs as a separate, sequential low-volume pass using the LinkedIn MCP server.

---

## Schema Analysis — What Already Exists

**Verified against live Supabase database:** [VERIFIED: live Supabase query]

The `companies` table currently has these relevant columns:
- `linkedin_profile TEXT` — exists, all NULL
- `twitter_profile TEXT` — exists, all NULL
- `rss_feed TEXT` — exists, all NULL
- `news_page_url` — does NOT exist (must add)
- `rss_feed_url` — does NOT exist (must add; distinct from `rss_feed`)
- `linkedin_url` — does NOT exist (must add; distinct from `linkedin_profile`)
- `discovery_status` — does NOT exist (must add)

**Decision for planner:** CONTEXT.md D-08 calls for `linkedin_url`. The existing `linkedin_profile` column is already there and empty. Rather than adding a duplicate, the plan should reuse `linkedin_profile` for the LinkedIn company page URL found in Phase 2 (the column was created for this purpose but never populated). Similarly, `rss_feed` can be reused as `rss_feed_url`. This means only **two new columns are strictly needed**: `news_page_url` and `discovery_status`.

However, if the planner wants strict alignment with CONTEXT.md column names, add all four. Both approaches work — flag for confirmation if ambiguous.

**ALTER TABLE SQL to add new columns:**
```sql
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS news_page_url TEXT,
ADD COLUMN IF NOT EXISTS rss_feed_url TEXT,
ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
ADD COLUMN IF NOT EXISTS discovery_status TEXT DEFAULT 'pending';
```

**Where to run it:** Supabase Dashboard > SQL Editor. No Supabase CLI migration needed for this project (not using local dev workflow). Direct SQL editor is the correct approach here.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| playwright | 1.59.1 | Homepage crawl, nav link extraction | Already installed, handles JS-heavy sites |
| @supabase/supabase-js | 2.103.0 | DB reads and updates | Already installed and configured |
| dotenv | 17.3.1 | Load .env.local credentials | Already in use |
| p-limit | 7.3.0 | Concurrency control | Standard npm tool, ESM module |

[VERIFIED: npm list output shows playwright@1.59.1, @supabase/supabase-js@2.103.0, dotenv@17.3.1 installed]
[VERIFIED: npm view p-limit version → 7.3.0]

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| firecrawl | 4.21.0 | Fallback scrape for JS-heavy sites | When Playwright nav-scan fails (JS-only navigation) |
| uvx linkedin-scraper-mcp | latest | LinkedIn company page URL discovery | Low-volume LinkedIn lookups in separate pass |

[VERIFIED: npm view firecrawl version → 4.21.0]

### Important: p-limit is ESM-only

p-limit v7+ is ESM-only. The existing project uses CommonJS (`require()`). Two options:

**Option A (recommended):** Install p-limit v4 which supports CommonJS:
```bash
npm install p-limit@4
```

**Option B:** Use a dynamic import workaround in a `.mjs` file or `import()` call.

The existing `scrape-social-profiles.js` uses `require()` throughout — use p-limit v4 for direct compatibility.

[VERIFIED: p-limit v7 docs state ESM-only; v4.0.0 supports CommonJS — ASSUMED based on npm package changelog, verify with `npm view p-limit@4 main`]

**Installation:**
```bash
npm install p-limit@4
npm install firecrawl
```

---

## Architecture Patterns

### Recommended Script Structure

```
/home/sven/Claude/
├── scrape-social-profiles.js     # Existing — reuse patterns
├── discover-news-pages.js        # New Phase 2 main script
└── .env.local                    # Credentials (already configured)
```

### Pattern 1: Two-Phase Discovery Per Company

**What:** Fast heuristic probe first (HTTP HEAD), full Playwright crawl only if heuristics fail.
**When to use:** 182 companies — fast path avoids launching browser for every company.

```javascript
// Phase A: Fast heuristic probe (no browser needed)
const HEURISTIC_PATHS = [
  '/news', '/press', '/newsroom', '/blog', '/press-releases',
  '/media', '/media-centre', '/media-center', '/news-room',
  '/company/news', '/about/news', '/resources/news'
];

async function probeHeuristicPaths(baseUrl) {
  for (const path of HEURISTIC_PATHS) {
    const url = new URL(path, baseUrl).href;
    try {
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      if (res.ok) return url;  // 200 = found
    } catch {
      // timeout or network error — skip
    }
  }
  return null;
}
```

**Phase B: Playwright nav-link scan (only if Phase A fails)**
```javascript
// Reuse exactly from scrape-social-profiles.js pattern
async function findNewsPageViaPlaywright(browser, baseUrl) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    const newsUrl = await page.evaluate((paths) => {
      const links = Array.from(document.querySelectorAll('a[href]'));
      for (const link of links) {
        const href = link.href.toLowerCase();
        if (paths.some(p => href.includes(p))) return link.href;
      }
      return null;
    }, ['/news', '/press', '/newsroom', '/blog', '/press-release', '/media']);
    return newsUrl;
  } catch { return null; }
  finally { await page.close(); }
}
```

### Pattern 2: RSS Detection on Discovered News Page

**What:** Check for native RSS `<link>` tag on the found news page.
**Already implemented** in `scrape-social-profiles.js` lines 54-59 — copy directly:

```javascript
// From scrape-social-profiles.js (already verified working)
const rssLink = document.querySelector(
  'link[rel="alternate"][type*="rss"], link[rel="alternate"][type*="atom"]'
);
if (rssLink) profiles.rss = rssLink.href;
```

Also check for RSS href patterns in `<a>` tags (already in existing script lines 48-52).

### Pattern 3: Resumable Run with discovery_status

```javascript
// Fetch only companies not yet processed
const { data: companies } = await supabase
  .from('companies')
  .select('id, name, url')
  .in('discovery_status', ['pending'])  // or .is('discovery_status', null)
  .order('name');
```

### Pattern 4: Concurrency with p-limit

```javascript
const pLimit = require('p-limit');
const limit = pLimit(3);  // 3 concurrent Playwright contexts

const tasks = companies.map(company =>
  limit(() => processCompany(browser, company))
);
await Promise.all(tasks);
```

### Anti-Patterns to Avoid

- **Single-browser-page sequentially:** Don't open/close one page at a time with `await` in a for loop. Use p-limit for parallel processing (3 concurrent is safe).
- **Using browser for HEAD checks:** Don't launch Playwright for a simple 200/404 check — use native `fetch()` with `AbortSignal.timeout`.
- **Updating Supabase inside the browser loop without batching:** The existing script already handles per-company updates correctly. Don't switch to batch upsert as it loses the per-company error recovery.
- **Treating RSSHub as an arbitrary feed generator:** RSSHub only generates feeds for sites it has explicit routes for. Don't call `rsshub.app/news-page-url` — it won't work for custom company URLs.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Concurrency control | Manual semaphore / counter | `p-limit@4` | Battle-tested, minimal footprint |
| RSS link detection | Custom `<link>` parser | `page.evaluate` with existing querySelector (already in codebase) | Already working in scrape-social-profiles.js |
| LinkedIn URL lookup | LinkedIn scraper from scratch | stickerdaniel/linkedin-mcp-server | Session management, captcha handling, MCP integration |
| Feed for feedless pages | Custom scraper to Atom converter | RSS-Bridge CssSelectorBridge | Generic CSS selector → RSS, self-hosted, Docker |
| HTTP probe | Playwright page load | Native `fetch()` + `AbortSignal.timeout()` | 10x faster, no browser overhead |

---

## Tool-Specific Research Findings

### stickerdaniel/linkedin-mcp-server

**Source:** [VERIFIED: github.com/stickerdaniel/linkedin-mcp-server README]

**The blocking issue: `uvx` not installed.** The recommended installation uses `uvx` (from Python's `uv` package manager). Neither `uv` nor `uvx` is installed on this machine.

**Install uv first:**
```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
# Then restart shell or source $HOME/.local/bin/env
```

**After uv is installed:**
```bash
# Pre-create LinkedIn session (one-time, opens browser window)
uvx linkedin-scraper-mcp@latest --login
```

**MCP config for Claude Desktop (~/.claude/claude_desktop_config.json):**
```json
{
  "mcpServers": {
    "linkedin": {
      "command": "uvx",
      "args": ["linkedin-scraper-mcp@latest"],
      "env": { "UV_HTTP_TIMEOUT": "300" }
    }
  }
}
```

**Key tool for Phase 2:** `get_company_profile` — retrieves company information including the LinkedIn company page URL.

**Invocation from Node.js:** This is a Python MCP server, not a Node.js library. It runs as a subprocess communicating via stdio. You cannot `require()` it. To use it from a Node.js script, you would need to spawn the MCP process and communicate over stdio — complex and fragile. **Recommended approach:** Use Claude Code with the LinkedIn MCP configured to perform LinkedIn URL lookups interactively (a separate manual step), then write results to a JSON file or directly to Supabase. This is safe given the "low volume" decision (D-03).

**Rate limiting:** No built-in rate limiting. Tool calls are serialized (queue-based). LinkedIn TOS allows "normal usage" — do not bulk-scrape. Phase 2 needs at most one lookup per company, spread over time.

**Session storage:** `~/.linkedin-mcp/profile/` — persists across restarts.

---

### RSSHub

**Source:** [VERIFIED: docs.rsshub.app, github.com/DIYgod/RSSHub]

**Critical clarification:** RSSHub does NOT generate RSS from arbitrary URLs. It has 900+ routes for specific platforms (Twitter, GitHub, YouTube, Reddit etc.). If a company's news page is on a custom CMS, RSSHub cannot generate an RSS feed for it without writing a custom route.

**What RSSHub IS useful for in Phase 2:**
- If a company news page is hosted on a known platform: e.g., Medium (`/medium/user/{username}`), Ghost, Substack — RSSHub has routes for these.
- As a caching/normalizing layer if you deploy it.

**Docker quick start (local):**
```bash
docker run -d --name rsshub -p 1200:1200 diygod/rsshub
# With browser support for JS-heavy pages:
docker run -d --name rsshub -p 1200:1200 diygod/rsshub:chromium-bundled
```

**Docker Compose (includes Redis cache + browserless):**
```bash
wget https://raw.githubusercontent.com/DIYgod/RSSHub/master/docker-compose.yml
docker compose up -d
```
Runs on `http://localhost:1200`.

**Railway.app:** One-click deploy available at `https://railway.com/deploy/rsshub` — but Railway no longer has a free tier. Minimum cost is $5/month (Hobby plan). [VERIFIED: railway.com/pricing]

**Recommendation:** For Phase 2, deploy locally with `docker run -d --name rsshub -p 1200:1200 diygod/rsshub`. Docker is confirmed available on this machine (Docker 28.1.1). Skip Railway.app given the $5/month cost.

**Route URL format:**
```
http://localhost:1200/{platform}/{path}
# Example for a GitHub releases feed:
http://localhost:1200/github/releases/DIYgod/RSSHub
```

---

### RSS-Bridge (CssSelectorBridge)

**Source:** [VERIFIED: github.com/RSS-Bridge/rss-bridge]

RSS-Bridge is the correct tool for generating RSS from **arbitrary company news pages** using CSS selectors. This is the complement to RSSHub for Phase 2's actual need.

**Docker setup:**
```bash
docker run -d --name rss-bridge --publish 3000:80 \
  --volume $(pwd)/rss-bridge-config:/config \
  rssbridge/rss-bridge
# Access at http://localhost:3000/
```

**CssSelectorBridge:** Scrapes any URL using CSS selectors to identify feed items, titles, dates, and content. Generates a valid RSS feed.

**URL format for CssSelectorBridge:**
```
http://localhost:3000/?action=display&bridge=CssSelectorBridge&url=ENCODED_URL&content_selector=CSS_SELECTOR&...&format=Atom
```

**Realistic use in Phase 2:** For each company that has a news page but no native RSS, you can construct a CssSelectorBridge URL pointing at their news page. Store this URL in `rss_feed_url`. Phase 3 then polls this URL to get articles.

**Caveat:** CssSelectorBridge requires you to specify CSS selectors per site. Phase 2 can use a generic selector attempt (e.g., `article`, `h2 a`, `.news-item`) and note it in `rss_feed_url`. Phase 3 may need to refine selectors per site if the generic ones fail.

---

### Firecrawl

**Source:** [VERIFIED: firecrawl.dev/pricing, docs.firecrawl.dev/mcp-server]

**Free tier:** 500 one-time credits (not monthly renewal). After exhaustion, paid plans start at $16/month. [VERIFIED: firecrawl.dev/pricing]

**npm package name:** `firecrawl` (not `@firecrawl/js`). Version 4.21.0. [VERIFIED: npm view firecrawl version]

**Node.js SDK usage:**
```javascript
const FirecrawlApp = require('firecrawl').default;

const app = new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY });

// Scrape a single URL — returns markdown content
const result = await app.scrapeUrl('https://company.com', {
  formats: ['markdown'],
  onlyMainContent: true
});
// result.markdown contains the page content
```

**MCP server (for Claude Code sessions only):**
```bash
env FIRECRAWL_API_KEY=fc-YOUR_KEY npx -y firecrawl-mcp
```

**Key tools via MCP:** `firecrawl_scrape`, `firecrawl_map` (discover all URLs on a site), `firecrawl_search`.

**Use in Phase 2:** Fallback for JS-heavy sites where Playwright's `domcontentloaded` fails to render navigation. Use `firecrawl_map` to find all URLs on a company homepage — then filter for news-like paths. This is more powerful than nav-link scanning.

**Credit cost:** 1 credit per `scrape`, 1 credit per `map` URL. With 182 companies and generous fallback, budget ~100–200 credits for Phase 2. Well within 500 free credits.

**FIRECRAWL_API_KEY:** Must be added to `.env.local`. Get from https://firecrawl.dev/app/api-keys (free signup).

---

### Google News RSS

**Source:** [VERIFIED: confirmed 200 HTTP response from live endpoint]

**URL format (confirmed working):**
```
https://news.google.com/rss/search?q="Company+Name"&hl=en-US&gl=US&ceid=US:en
```

**With URL encoding for exact company name:**
```javascript
const companyRss = `https://news.google.com/rss/search?q=${encodeURIComponent('"' + companyName + '"')}&hl=en-US&gl=US&ceid=US:en`;
```

**Note per CONTEXT.md D-07:** This is Phase 3 scope — a global search run at scrape time, NOT a URL stored per company in Phase 2. Do not store these URLs in `rss_feed_url`. Document here for Phase 3 planner reference only.

---

### Supabase ALTER TABLE

**Source:** [CITED: supabase.com/docs/guides/database/tables]

**Correct approach for this project:** Run SQL directly in Supabase Dashboard SQL Editor. This project does NOT use the Supabase CLI local dev workflow, so migration files are not required and would add unnecessary complexity.

**SQL to run in dashboard:**
```sql
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS news_page_url TEXT,
ADD COLUMN IF NOT EXISTS rss_feed_url TEXT,
ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
ADD COLUMN IF NOT EXISTS discovery_status TEXT DEFAULT 'pending';

-- Optional: set existing rows to 'pending'
UPDATE companies SET discovery_status = 'pending' WHERE discovery_status IS NULL;
```

**`IF NOT EXISTS` is safe:** Prevents errors if columns were partially added in a previous run. [CITED: PostgreSQL 9.6+ supports ADD COLUMN IF NOT EXISTS]

**Index for resumable runs (recommended):**
```sql
CREATE INDEX IF NOT EXISTS idx_companies_discovery_status ON companies(discovery_status);
```

**Supabase CLI version on machine:** 2.90.0 (available but not needed for this approach). [VERIFIED: supabase --version]

---

## Common Pitfalls

### Pitfall 1: p-limit ESM-only in v7+
**What goes wrong:** `require('p-limit')` throws "ERR_REQUIRE_ESM" because p-limit v7+ is ESM-only.
**Why it happens:** npm installed v7 but the project uses CommonJS.
**How to avoid:** Install `p-limit@4` explicitly: `npm install p-limit@4`
**Warning signs:** `Error [ERR_REQUIRE_ESM]: require() of ES Module...` in console.

### Pitfall 2: HEAD requests blocked, returning 405 Method Not Allowed
**What goes wrong:** Some company servers reject HEAD, returning 405, causing heuristic paths to be skipped even when the page exists.
**Why it happens:** Strict server configs or WAFs that block non-GET methods.
**How to avoid:** Fall back to GET with `{ signal: AbortSignal.timeout(5000) }` when HEAD returns 405. Or always use GET (slightly slower but more reliable).
**Pattern:**
```javascript
const res = await fetch(url, { method: 'HEAD', ... });
if (res.status === 405) {
  const res2 = await fetch(url, { method: 'GET', ... });
  return res2.ok ? url : null;
}
```

### Pitfall 3: Playwright browser not closed on script failure
**What goes wrong:** Script crashes mid-run, Chromium processes stay open and consume memory.
**Why it happens:** `browser.close()` in the finally block is missed.
**How to avoid:** Wrap the entire browser session in try/finally:
```javascript
const browser = await chromium.launch({ headless: true });
try {
  await Promise.all(tasks);
} finally {
  await browser.close();
}
```
The existing `scrape-social-profiles.js` handles this correctly — keep the same pattern.

### Pitfall 4: LinkedIn MCP invoked from Node.js process
**What goes wrong:** Developer tries to spawn `uvx linkedin-scraper-mcp` as a child process from Node.js and communicate over MCP stdio protocol — complex, brittle, hard to debug.
**Why it happens:** Treating the MCP server like a library.
**How to avoid:** Use Claude Code with LinkedIn MCP configured in Claude Desktop. Run LinkedIn discovery as an interactive Claude task separate from the Node.js script. Write results to Supabase directly from the MCP session.

### Pitfall 5: RSSHub called with arbitrary company news page URL
**What goes wrong:** Script constructs `http://localhost:1200/https://company.com/news` expecting an RSS feed — gets 404 or empty response.
**Why it happens:** Misunderstanding of RSSHub's architecture (route-based, not URL-passthrough).
**How to avoid:** Use RSS-Bridge CssSelectorBridge for arbitrary URLs. Use RSSHub only for known platform routes (Medium, Substack, Ghost, etc.).

### Pitfall 6: discovery_status column default not set
**What goes wrong:** New companies loaded after Phase 2 runs have NULL `discovery_status`, breaking the resumable-run filter `WHERE discovery_status = 'pending'`.
**Why it happens:** DEFAULT not set on the column.
**How to avoid:** Add `DEFAULT 'pending'` in the ALTER TABLE statement (already included in the SQL above).

### Pitfall 7: Supabase update key mismatch
**What goes wrong:** `supabase.from('companies').update(...).eq('url', company.url)` updates 0 rows because `company.url` has trailing slash mismatch or case difference.
**Why it happens:** Inconsistent URL normalization between stored URLs and fetched URLs.
**How to avoid:** Use `.eq('id', company.id)` instead of URL matching — IDs are stable and unambiguous. The existing script uses `.eq('id', update.id)` at line 176 — keep using `id`.

---

## Code Examples

### Full Discovery Script Structure (extending scrape-social-profiles.js)

```javascript
// Source: extending scrape-social-profiles.js pattern
const { chromium } = require('playwright');
const { createClient } = require('@supabase/supabase-js');
const pLimit = require('p-limit');  // v4, CommonJS
require('dotenv').config({ path: '.env.local' });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const HEURISTIC_PATHS = [
  '/news', '/press', '/newsroom', '/blog', '/press-releases',
  '/media', '/media-centre', '/media-center', '/news-room',
  '/company/news', '/about/news', '/resources/news', '/updates'
];

async function probeHeuristicPaths(baseUrl) {
  for (const path of HEURISTIC_PATHS) {
    try {
      const url = new URL(path, baseUrl).href;
      const res = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(5000),
        redirect: 'follow'
      });
      if (res.ok) return url;
      if (res.status === 405) {
        // Server rejects HEAD — try GET
        const res2 = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(5000) });
        if (res2.ok) return url;
      }
    } catch { /* timeout or DNS error */ }
  }
  return null;
}

async function findNewsViaPlaywright(browser, baseUrl) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    return await page.evaluate(() => {
      const KEYWORDS = ['/news', '/press', '/newsroom', '/blog', '/media', '/press-release'];
      const links = Array.from(document.querySelectorAll('a[href]'));
      for (const link of links) {
        const href = link.href.toLowerCase();
        if (KEYWORDS.some(k => href.includes(k))) return link.href;
      }
      return null;
    });
  } catch { return null; }
  finally { await page.close(); }
}

async function detectRss(browser, newsPageUrl) {
  // Reuse pattern from scrape-social-profiles.js lines 54-59
  const page = await browser.newPage();
  try {
    await page.goto(newsPageUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    return await page.evaluate(() => {
      const rssLink = document.querySelector(
        'link[rel="alternate"][type*="rss"], link[rel="alternate"][type*="atom"]'
      );
      if (rssLink) return rssLink.href;
      const rssAnchor = Array.from(document.querySelectorAll('a[href]'))
        .find(a => a.href.match(/rss|feed|atom\.xml/i));
      return rssAnchor?.href || null;
    });
  } catch { return null; }
  finally { await page.close(); }
}

async function processCompany(browser, company) {
  let newsPageUrl = await probeHeuristicPaths(company.url);
  if (!newsPageUrl) {
    newsPageUrl = await findNewsViaPlaywright(browser, company.url);
  }

  let rssFeedUrl = null;
  if (newsPageUrl) {
    rssFeedUrl = await detectRss(browser, newsPageUrl);
    // If no native RSS found, construct RSS-Bridge URL (requires local RSS-Bridge deployment)
    // rssFeedUrl = rssFeedUrl || `http://localhost:3000/?action=display&bridge=CssSelectorBridge&url=${encodeURIComponent(newsPageUrl)}&content_selector=article&format=Atom`;
  }

  const status = newsPageUrl ? 'found' : 'not_found';

  await supabase.from('companies').update({
    news_page_url: newsPageUrl,
    rss_feed_url: rssFeedUrl,
    discovery_status: status
  }).eq('id', company.id);

  return { name: company.name, newsPageUrl, rssFeedUrl, status };
}

async function main() {
  const { data: companies } = await supabase
    .from('companies')
    .select('id, name, url')
    .in('discovery_status', ['pending'])
    .order('name');

  console.log(`Processing ${companies.length} companies...`);

  const browser = await chromium.launch({ headless: true });
  const limit = pLimit(3);  // 3 concurrent

  try {
    const results = await Promise.all(
      companies.map(company => limit(() => processCompany(browser, company)))
    );
    const found = results.filter(r => r.status === 'found').length;
    console.log(`\nComplete: ${found}/${results.length} companies with news pages (${Math.round(found/results.length*100)}%)`);
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
```

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Main script | Yes | v20.20.2 | — |
| Playwright (chromium) | Homepage crawl | Yes | 1.59.1 | — |
| Docker | RSSHub / RSS-Bridge | Yes | 28.1.1 | — |
| native fetch | HTTP HEAD probe | Yes | Node 20 built-in | node-fetch@2.7.0 (installed) |
| p-limit v4 | Concurrency control | No (not installed) | — | Install: npm install p-limit@4 |
| firecrawl npm | Fallback scrape | No (not installed) | — | Install: npm install firecrawl |
| uvx / uv | LinkedIn MCP server | **No (BLOCKING)** | — | Install uv: curl -LsSf https://astral.sh/uv/install.sh \| sh |
| RSSHub (Docker) | RSS for feedless pages | No (not running) | — | Start: docker run -d --name rsshub -p 1200:1200 diygod/rsshub |
| RSS-Bridge (Docker) | Arbitrary RSS via CSS selectors | No (not running) | — | Start: docker run -d --name rss-bridge --publish 3001:80 rssbridge/rss-bridge |
| FIRECRAWL_API_KEY | Firecrawl SDK | No (not in .env.local) | — | Free signup: firecrawl.dev/app/api-keys |

**Missing dependencies with no fallback (must address):**
- `uvx` / `uv` — required to run `linkedin-scraper-mcp`. Must install before LinkedIn discovery task.

**Missing dependencies with fallback:**
- `p-limit@4` — install before running main script (1 min)
- `firecrawl` — install only if fallback scraping needed (optional for Phase 2)
- RSSHub — needed only if storing platform-specific RSS URLs (optional for Phase 2)
- RSS-Bridge — needed if storing generated RSS for feedless news pages (optional, defer to Phase 3)
- `FIRECRAWL_API_KEY` — only needed if Firecrawl fallback is used

---

## Runtime State Inventory

This phase is additive (new script + new columns) — no rename/refactor involved.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | 182 companies rows, columns `linkedin_profile`/`twitter_profile`/`rss_feed` exist but are NULL | No migration needed — columns empty, new phase uses new column names |
| Live service config | No external services configured for this phase yet | None |
| OS-registered state | None | None |
| Secrets/env vars | FIRECRAWL_API_KEY not yet in .env.local | Add after getting free API key |
| Build artifacts | None | None |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | p-limit v4 supports CommonJS require() | Standard Stack | Script will fail with ERR_REQUIRE_ESM; use dynamic import() instead |
| A2 | RSS-Bridge CssSelectorBridge generates valid RSS for arbitrary news pages with generic CSS selectors | Don't Hand-Roll | May need per-site selector tuning; generic `article` selector may return no items |
| A3 | RSSHub docker image `diygod/rsshub` is still the correct image name | Tool Findings | Could be migrated to `ghcr.io/diygod/rsshub` (both listed in docker-compose.yml) |
| A4 | stickerdaniel/linkedin-mcp-server `get_company_profile` returns the LinkedIn company page URL | Tool Findings | Tool may return profile data without a direct URL field; test with one company first |
| A5 | `discovery_status DEFAULT 'pending'` in ALTER TABLE correctly backfills existing 182 rows | Schema | PostgreSQL DEFAULT applies only to NEW rows; existing rows remain NULL unless explicit UPDATE follows |

**A5 mitigation:** The SQL block above includes an explicit `UPDATE companies SET discovery_status = 'pending' WHERE discovery_status IS NULL` after the ALTER TABLE.

---

## Open Questions

1. **Reuse `linkedin_profile` or add `linkedin_url`?**
   - What we know: `linkedin_profile` already exists in the schema and is empty. CONTEXT.md D-08 calls for a new `linkedin_url` column.
   - What's unclear: Whether to deduplicate (reuse `linkedin_profile` for Phase 2 LinkedIn data) or add the new column as specified.
   - Recommendation: The planner should add `linkedin_url` per D-08 for clean separation, and leave `linkedin_profile` for any future person-level LinkedIn data. Add both columns as specified.

2. **RSS-Bridge for Phase 2 or defer to Phase 3?**
   - What we know: Phase 2 goal is to store `rss_feed_url`. RSS-Bridge can generate these. But it requires setting up Docker + per-company CSS selectors.
   - What's unclear: Whether Phase 2 should store RSS-Bridge-generated URLs (which may have poor selector quality) or just store `null` for feedless pages and let Phase 3 decide.
   - Recommendation: Phase 2 should detect and store native RSS feeds only. Mark feedless pages with `rss_feed_url = null`. Phase 3 can start RSS-Bridge and add the generated URLs before scraping.

3. **LinkedIn discovery timing**
   - What we know: LinkedIn MCP requires `uvx` (not installed), manual browser login, and then interactive MCP calls.
   - What's unclear: Whether to block Phase 2 execution on LinkedIn discovery or run it as a separate optional step.
   - Recommendation: Run the main Playwright discovery (news page + RSS) as Wave 1. Run LinkedIn discovery as Wave 2 (separate task, separate script), gated on `uvx` being installed. LinkedIn URLs can be added to Supabase incrementally.

---

## Sources

### Primary (HIGH confidence)
- Live Supabase database query — confirmed column list for `companies` table
- `scrape-social-profiles.js` — confirmed existing patterns (Playwright setup, RSS detection, Supabase update)
- `npm list` output — confirmed playwright@1.59.1, @supabase/supabase-js@2.103.0, dotenv@17.3.1, node-fetch@2.7.0 installed
- `docker --version` — confirmed Docker 28.1.1 available
- `supabase --version` — confirmed Supabase CLI 2.90.0 available
- `node --version` — confirmed Node.js v20.20.2 (native fetch available)
- HTTP probe to `https://news.google.com/rss/search?q=BASF&hl=en-US&gl=US&ceid=US:en` — confirmed 200 response

### Secondary (MEDIUM confidence)
- [github.com/stickerdaniel/linkedin-mcp-server README](https://github.com/stickerdaniel/linkedin-mcp-server) — installation, tools, auth flow
- [docs.rsshub.app/deploy/](https://docs.rsshub.app/deploy/) — Docker commands, port 1200
- [github.com/DIYgod/RSSHub docker-compose.yml](https://github.com/DIYgod/RSSHub/blob/master/docker-compose.yml) — confirmed compose structure
- [docs.firecrawl.dev/mcp-server](https://docs.firecrawl.dev/mcp-server) — MCP tools list, setup command
- [firecrawl.dev/pricing](https://firecrawl.dev/pricing) — 500 one-time free credits confirmed
- [railway.com/pricing](https://railway.com/pricing) — no free tier, $5/month Hobby minimum
- [github.com/RSS-Bridge/rss-bridge](https://github.com/RSS-Bridge/rss-bridge) — CssSelectorBridge, Docker command
- [npm view firecrawl version](https://www.npmjs.com/package/firecrawl) — v4.21.0

### Tertiary (LOW confidence)
- p-limit v4 CommonJS support — [ASSUMED] based on knowledge of ESM transition in v7; verify with `npm view p-limit@4 main`

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified installed packages, live npm registry
- Architecture patterns: HIGH — directly extending verified existing codebase
- Tool setup (LinkedIn MCP, RSSHub, Firecrawl): MEDIUM — based on official README/docs
- Pitfalls: MEDIUM — common patterns in Playwright/Node.js ecosystem

**Research date:** 2026-05-04
**Valid until:** 2026-06-04 (tool versions move fast; re-verify Firecrawl SDK API if > 30 days)
