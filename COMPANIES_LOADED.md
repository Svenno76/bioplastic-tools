# Companies Data Import Summary

**Status:** ✅ COMPLETE

## Numbers
- **Total files:** 245 company profile markdown files
- **After filtering (websites only):** 190 companies
- **After deduplication:** 182 unique companies
- **Successfully loaded to Supabase:** 182 companies

## Source
- **Repository:** https://github.com/Svenno76/bioplastic-website
- **Files location:** `/content/companies/`

## Database Location
- **Database:** Supabase (jfxbdwogjhlidpzieyzy)
- **Table:** `companies`
- **Columns:** 
  - `id` (UUID)
  - `name` (TEXT)
  - `url` (TEXT, UNIQUE)
  - `description` (TEXT)
  - `industry` (TEXT) — from company_type
  - `headquarters_location` (TEXT)
  - `change_status` (TEXT) — default 'new'
  - `created_at`, `updated_at` (TIMESTAMPTZ)

## Next Steps

### To Add LinkedIn & Twitter Profiles
The GitHub repo doesn't have social media links structured. To populate these:
1. Parse company markdown content for LinkedIn/Twitter URLs
2. Run manual lookups for missing companies
3. Add columns to table if needed

### Available Data Files
- `companies.json` — All 182 companies as JSON
- `companies.csv` — All 182 companies as CSV

## Query Examples

```sql
-- All companies
SELECT name, url, industry, status FROM companies ORDER BY name;

-- By industry
SELECT name, industry FROM companies WHERE industry = 'Bioplastic Producer';

-- Count by status
SELECT status, COUNT(*) FROM companies GROUP BY status;

-- Active companies in Europe
SELECT name, headquarters_location FROM companies 
WHERE status = 'Active' AND headquarters_location LIKE '%Europe%';
```
