# LinkedIn Scraper Setup Guide

## Current Status
- ✅ **Code:** Ready
- ⏳ **Authentication:** Requires LinkedIn credentials
- 🔄 **Fallback Mode:** Public data extraction enabled

## Two Implementation Modes

### Mode 1: Authenticated (RECOMMENDED)
Access company posts, updates, and engagement metrics.

**Setup:**
```bash
export LINKEDIN_EMAIL="your-email@example.com"
export LINKEDIN_PASSWORD="your-password"
node linkedin-scraper-authenticated.js
```

**What it extracts:**
- Company posts (full text)
- Timestamps
- Engagement metrics
- Article links
- Updates and announcements

**Limitations:**
- LinkedIn may detect and block repeated scraping
- May require 2FA handling
- Rate limited to ~1-2 requests per second

### Mode 2: Unauthenticated (FALLBACK)
Extract publicly visible information from company profiles.

**Setup:**
```bash
node linkedin-scraper-authenticated.js
# (runs without LINKEDIN_EMAIL/PASSWORD set)
```

**What it extracts:**
- Company description
- News section links
- Public profile information
- Visible announcements

**Limitations:**
- No access to company feed/posts
- Limited to about page content
- No timestamps on older updates

---

## Production Recommendations

### Option A: Manual Authentication (Simple)
1. Run authenticated scraper manually weekly
2. Store credentials in `.env` file (add to `.gitignore`)
3. Best for: Small teams, infrequent updates

### Option B: Scheduled with Rotation (Robust)
1. Use LinkedIn API (requires business account)
2. Rotate between multiple test accounts
3. Implement exponential backoff for rate limits
4. Best for: Production, high-volume scraping

### Option C: Hybrid Approach (RECOMMENDED)
1. **Primary:** RSS feeds (already working)
2. **Secondary:** Company news pages (Cheerio)
3. **Tertiary:** LinkedIn (when credentials available)

---

## Next Steps

1. **Test with credentials:**
   ```bash
   export LINKEDIN_EMAIL="sven.cammerer@gmail.com"
   export LINKEDIN_PASSWORD="<your-password>"
   node linkedin-scraper-authenticated.js
   ```

2. **Monitor LinkedIn's anti-bot detection**
   - If scraper fails, LinkedIn may have updated selectors
   - Check browser console for selector mismatches

3. **Consider LinkedIn API alternatives:**
   - LinkedIn Official API (business accounts only)
   - Third-party data providers (Apollo, Clearbit)
   - Manual post tracking

---

## Architecture in Production

```
LinkedIn Scraper (authenticated)
     ↓
Articles extracted from company posts
     ↓
Deduplication (check against existing URLs)
     ↓
Date filtering (last 4 weeks)
     ↓
Database insert (news table)
     ↓
Schedule: Daily at 8 AM via cron/GitHub Actions
```

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Element not found" | LinkedIn HTML changed, update selectors |
| "Login failed" | Check email/password, 2FA may be required |
| "Rate limited" | Add delay between requests (1-2 sec) |
| "No posts found" | Company may not have public posts enabled |

