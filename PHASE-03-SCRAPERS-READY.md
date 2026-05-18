# Phase 03 - Multi-Source Scrapers: READY FOR TESTING

**Status:** ✅ COMPLETE (2026-05-18)  
**What's done:** LinkedIn + Twitter scrapers with rate limiting (40/day, 10-60s random delays)  
**What's next:** Test with credentials, scale to 182 companies, implement news page scraper

---

## Quick Start for Next Session

### 1. Read This First
- Memory: `/home/sven/.claude/projects/-home-sven-Claude/memory/bioplasticsportal_phase3_scrapers_complete.md`
- Session summary: `.planning/phases/03-daily-article-scraper/SESSION-2026-05-18-SUMMARY.md`
- Quick ref: `.planning/phases/03-daily-article-scraper/03-SCRAPERS-SUMMARY.md`

### 2. Test LinkedIn (Requires Credentials)
```bash
export LINKEDIN_EMAIL="your-email@example.com"
export LINKEDIN_PASSWORD="your-password"
node linkedin-scraper-authenticated.js
```

Expected: 9 companies scraped, random delays between each, articles inserted to DB

### 3. Test Twitter (No Credentials)
```bash
node twitter-scraper-playwright.js
```

Expected: 9 companies scraped, tweets extracted, 4-week filter applied

### 4. Verify Database
Check Supabase `news` table for new articles from LinkedIn and Twitter sources.

---

## What Was Built

### LinkedIn Scraper (`linkedin-scraper-authenticated.js`)
```
✅ Dual-mode: authenticated (full posts) + unauthenticated (fallback)
✅ Rate limiting: 40 companies/day, 10-60s random delays
✅ 4-week article filtering
✅ URL-based deduplication
✅ Playwright browser automation
✅ Comprehensive error handling
```

### Twitter Scraper (`twitter-scraper-playwright.js`)
```
✅ Public feed scraping (no auth)
✅ Rate limiting: 40 companies/day, 10-60s random delays
✅ Multiple DOM selectors (primary + fallback)
✅ 4-week date filtering
✅ URL-based deduplication
✅ Cloudflare protection handling
```

### Rate Limiting
Both scrapers implement:
- Maximum 40 companies per day (sustainable for LinkedIn)
- Random 10-60 second delays between each company
- Prevents IP bans and anti-bot detection
- 182 companies = 4.5 days for full scan cycle

### Documentation
- **Full guide:** `.planning/phases/03-daily-article-scraper/03-EXECUTION-SCRAPERS-LINKEDIN-TWITTER.md` (110+ lines)
- **Quick ref:** `.planning/phases/03-daily-article-scraper/03-SCRAPERS-SUMMARY.md`
- **Session summary:** `.planning/phases/03-daily-article-scraper/SESSION-2026-05-18-SUMMARY.md`

---

## Company List (POC: 10)

All have LinkedIn + Twitter configured:
1. Biome Bioplastics
2. CARBIOS
3. Amcor
4. Wacker Chemie AG
5. Verde Bioresins
6. Urobo Biotech
7. Agilyx
8. AIMPLAS
9. ALPLA

---

## Testing Plan

| Test | Command | Expected Result |
|------|---------|-----------------|
| LinkedIn Auth | `LINKEDIN_EMAIL=... LINKEDIN_PASSWORD=... node linkedin-scraper-authenticated.js` | 9 companies, ~20-50 articles, DB insert |
| LinkedIn NoAuth | `node linkedin-scraper-authenticated.js` | 9 companies, fallback to /about/, 0-5 articles |
| Twitter | `node twitter-scraper-playwright.js` | 9 companies, 20-40 recent tweets, DB insert |

---

## Known Issues

| Issue | Solution |
|-------|----------|
| LinkedIn blocks unauthenticated bots | Use authenticated mode with credentials |
| CAPTCHA on login | Wait 24h, use different email |
| Cloudflare 403 on Twitter | Wait 1-2h, switch to RSS feeds |
| Old articles appearing | Auto-filtered by 4-week date check |

---

## Files in This Repository

| File | Purpose | Status |
|------|---------|--------|
| `linkedin-scraper-authenticated.js` | LinkedIn scraper | ✅ Complete |
| `twitter-scraper-playwright.js` | Twitter scraper | ✅ Complete |
| `.planning/phases/03-daily-article-scraper/03-EXECUTION-SCRAPERS-LINKEDIN-TWITTER.md` | Full technical docs | ✅ Complete |
| `.planning/phases/03-daily-article-scraper/03-SCRAPERS-SUMMARY.md` | Quick reference | ✅ Complete |
| `.planning/phases/03-daily-article-scraper/SESSION-2026-05-18-SUMMARY.md` | Session summary | ✅ Complete |
| `LINKEDIN_SCRAPER_README.md` | Setup guide (previous) | ✅ Reference |

---

## Rate Limiting Code Pattern

Both scrapers use this pattern:

```javascript
const MAX_COMPANIES_PER_DAY = 40;
let companiesScrapedToday = 0;

function getRandomDelay(minSeconds = 10, maxSeconds = 60) {
  return Math.random() * (maxSeconds - minSeconds) * 1000 + minSeconds * 1000;
}

for (const company of POC_COMPANIES) {
  if (companiesScrapedToday >= MAX_COMPANIES_PER_DAY) {
    console.log(`⏸️  Reached daily limit`);
    break;
  }
  
  // Scraping logic here
  companiesScrapedToday++;
  
  if (companiesScrapedToday < POC_COMPANIES.length) {
    const delayMs = getRandomDelay(10, 60);
    console.log(`⏱️  Waiting ${(delayMs/1000).toFixed(1)}s...`);
    await new Promise(r => setTimeout(r, delayMs));
  }
}
```

---

## Next Session Tasks

### Session 2: News Page Scraper
- [ ] Implement company news page scraper (Cheerio HTML parser)
- [ ] Create unified orchestrator script
- [ ] Test all 4 sources together (LinkedIn + Twitter + RSS + News Pages)
- [ ] Scale to 182 companies

### Session 3: Automation & Integration
- [ ] Daily cron execution (8 AM)
- [ ] GitHub Actions or crontab setup
- [ ] Monitoring & alerting
- [ ] UI integration with news feed

---

## Data Structure

All articles inserted to Supabase `news` table:
```json
{
  "title": "First 100 chars",
  "url": "unique per source",
  "summary": "Full content (500 chars max)",
  "published_at": "2026-05-18T14:30:00Z",
  "source_url": "profile URL",
  "source_name": "Company Name - LinkedIn/Twitter",
  "company": ["Company Name"]
}
```

---

## Scaling Checklist

To scale from 10 to 182 companies:

- [ ] Extract all companies from database:
  ```sql
  SELECT id, name, linkedin_url, twitter_handle 
  FROM companies 
  WHERE linkedin_url IS NOT NULL OR twitter_handle IS NOT NULL
  ORDER BY name;
  ```

- [ ] Update `POC_COMPANIES` array in both scrapers
- [ ] Test with 20-30 companies first (verify rate limiting)
- [ ] Run daily cron execution
- [ ] Monitor for rate limit hits
- [ ] Adjust delays if needed

---

## Memory Backup

Session state saved to:
`/home/sven/.claude/projects/-home-sven-Claude/memory/bioplasticsportal_phase3_scrapers_complete.md`

This file contains:
- Implementation status
- Rate limiting strategy
- File locations
- Testing commands
- Next steps
- Key implementation details

Load this in next session for seamless context transfer.

---

**Completed:** 2026-05-18  
**By:** Claude (Haiku 4.5)  
**Status:** Ready for Testing & Scale  
**Next Phase:** News page scraper implementation
