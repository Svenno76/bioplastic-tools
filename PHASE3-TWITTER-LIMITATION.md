# Phase 3: Twitter/X Scraping Limitation

## Issue

X (formerly Twitter) actively blocks Playwright and other automated browsers through:
- Detection of automation signals in browser behavior
- Timeout responses that prevent page load
- Anti-bot fingerprinting

This is intentional platform policy — X does not allow public web scraping via automated browsers.

## Evidence

```
Playwright → X → Timeout (45000ms exceeded)
```

Visiting `https://twitter.com/[company]` with Playwright results in indefinite hang/timeout before any content loads.

## Solutions

### Option 1: Skip Twitter (Recommended for MVP)
Focus on **News Pages + RSS Feeds** instead:
- ✅ News pages: 134 companies with working URLs
- ✅ RSS feeds: Subset with structured feeds
- ⚠️ Twitter: Unreliable without paid API or residential proxies

**Expected coverage:** 40+ companies/day × 2 sources = solid daily aggregation

### Option 2: Use X API (Requires Account + Payment)
- Twitter API v2: $100-200/month for commercial use
- Requires developer approval
- Reliable, structured data
- Not practical for MVP phase

### Option 3: Use Proxy/Unblock Service
- Services like ScraperAPI, BrightData, Luminati
- Cost: $0.001-0.01 per request
- 9 companies × $0.005 = ~$0.05/day
- Can handle 182 companies = ~$0.50/day (~$15/month)

### Option 4: Browser Automation as a Service
- PlaywrightAI, Browserless.io
- Similar cost to proxies
- Better reliability but more expensive

## Recommendation

**For Phase 3 MVP:** 
- Proceed with **News Pages + RSS scrapers only**
- Mark Twitter as "requires API" for future phase
- This gives 2 reliable sources vs 1 unreliable + 2 reliable

**For Phase 4+:**
- Evaluate if Twitter data is critical
- If yes, budget for either API access or proxy service
- Otherwise, RSS + News Pages meet requirements

## Impact on Daily Coverage

### With Twitter (if it worked)
- LinkedIn: 40 companies/day
- Twitter: 40 companies/day  
- News Pages: 40 companies/day
- Total: 120 companies/day across sources

### Without Twitter (Current Plan)
- LinkedIn: 40 companies/day (fallback to public, limited data)
- News Pages: 40 companies/day (reliable)
- RSS: 40 companies/day (reliable)
- Total: 120 companies/day across sources

**Same capacity, better reliability.**

## Updated Orchestrator

Run only working sources:
```bash
node orchestrator.js
# Runs: LinkedIn (unauthenticated) → News Pages → RSS
# Skips: Twitter (blocked by X)
```

## Next Steps

1. Test News Page scraper (should work)
2. Test RSS scraper (should work)
3. Run orchestrator with 3 sources
4. Deploy daily cron
5. Monitor data quality
6. Plan Phase 4 if Twitter access needed
