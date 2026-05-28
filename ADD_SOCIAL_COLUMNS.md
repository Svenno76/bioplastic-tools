# Adding Social Media & RSS Columns to Companies Table

## Current Status

✅ **182 companies** loaded to Supabase  
⚠️ **Missing columns:** linkedin_profile, twitter_profile, rss_feed

## Step 1: Add Columns via Supabase

Go to **Supabase Dashboard** → **SQL Editor** → Run this:

```sql
ALTER TABLE companies
ADD COLUMN IF NOT EXISTS linkedin_profile TEXT,
ADD COLUMN IF NOT EXISTS twitter_profile TEXT,
ADD COLUMN IF NOT EXISTS rss_feed TEXT;
```

**Visual Steps:**
1. [Supabase Dashboard](https://supabase.com/dashboard)
2. Click your project
3. Left sidebar: **SQL Editor**
4. Click **+ New Query**
5. Paste the SQL above
6. Click **▶ Run**

## Step 2: Populate with GitHub Data

Once columns exist, run:
```bash
cd ~/Claude
node enrich-companies-social.js
```

This will:
- Extract LinkedIn profiles from 5 markdown files
- Extract Twitter/X accounts from content
- Update database with found data

## Current Data in GitHub Repo

Found in **245 company markdown files**:
- **LinkedIn profiles:** 1 company (Urobo Biotech)
- **Twitter/X accounts:** 1 reference (Shine Bridge Global)
- **RSS feeds:** 0 found

## Enrichment Options

Since the GitHub repo has minimal social data, you can:

### Option A: Web Scraping
- Use Playwright to visit company websites
- Scrape footer links for social profiles
- Scrape for RSS feed links

### Option B: API Services
- **Apollo.io** - Company enrichment (has API)
- **Hunter.io** - Company data
- **LinkedIn API** - Direct LinkedIn lookups (requires auth)

### Option C: Manual Research
- Top 50 companies by revenue/market share
- Spot-check and manually add

## Expected Coverage After Enrichment

**Conservative estimate with web scraping:**
- LinkedIn: ~40-60% of companies
- Twitter: ~20-30% of companies
- RSS feeds: ~5-15% of companies (less common)

---

**Next:** Add columns first (Step 1), then run the enrichment script (Step 2)
