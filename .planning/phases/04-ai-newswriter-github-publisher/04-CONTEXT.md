# Phase 4: AI Newswriter + GitHub Publisher — Context

**Gathered:** 2026-05-15
**Status:** Ready for planning

<domain>
## Phase Boundary

For each article in Supabase with `change_status = 'new'`, call the Claude API to write a polished Hugo-compatible news story, then push the story as a markdown file to the bioplastic-website GitHub repo. Netlify auto-deploys on push.

This phase does NOT:
- Scrape articles (Phase 3)
- Schedule the pipeline (Phase 5)
- Implement writer personalities or per-category template customization (deferred refinement)

</domain>

<decisions>
## Implementation Decisions

### Story Format & Length
- **D-01:** Target length ~150 words per story — matching the existing stories in `bioplastic-website/content/news/`.
- **D-02:** Follow the existing 3-section template: lead paragraph + `## [Section 1]` + `## [Section 2]` + `## Source`. Section headings match the existing pattern (e.g. "Product Innovation", "Applications"). Keep this format consistent across all story types for now.

### Hugo Frontmatter
- **D-03:** `category` — Claude picks from this fixed list: `Product Launch`, `Partnerships`, `Plant Announcement`, `Investment & Funding`, `M&A`, `Regulatory & Policy`, `Market Analysis`, `Certifications`, `Financial Results`. Claude infers the best match from the article content.
- **D-04:** `company_type` — look up from Supabase `companies` table (`industry` column), matched by company name. If company not found in Supabase, leave empty.
- **D-05:** `tags` — array of company name(s) mentioned in the article (following existing story pattern).
- **D-06:** `company` — array of company name(s) from the article.
- **D-07:** `summary` — 50-word AI-written summary of the story (Claude writes this as part of the same generation call, not a separate call). This replaces the raw RSS snippet currently stored by the scraper.
- **D-08:** `source` — the `source_url` field from the Supabase news row (i.e. the original article URL).
- **D-09:** `draft: false` — publish immediately.
- **D-10:** Filename format: `YYYY-MM-DD-slug.md` where slug is kebab-case from the story title, written to `bioplastic-website/content/news/`.

### Publishing Gate & Batch Cap
- **D-11:** Cap at 10 articles per run, processing the oldest `change_status = 'new'` articles first (ORDER BY `published_at ASC LIMIT 10`).
- **D-12:** After a story is successfully pushed to GitHub, set `change_status = 'published'` on that row in Supabase. This requires a schema migration: ALTER the `news` table CHECK constraint to include `'published'` as a valid value.
- **D-13:** Publishing approach — write story markdown to the local clone at `/home/sven/Claude/bioplastic-website/content/news/`, then `git add`, `git commit`, `git push`. One commit per batch run (not one commit per story). The local clone's remote is `https://github.com/Svenno76/bioplastic-website.git`.

### Prompt Input Strategy
- **D-14:** Claude prompt input priority: use `title + full_content` if `full_content` is not null and has meaningful length (> 100 chars). Otherwise fall back to `title + summary`.
- **D-15:** Source fetch fallback — if `full_content IS NULL` AND `summary` is ≤ 20 words, attempt a fetch of `source_url` to get the full article text before prompting Claude. Use the same User-Agent and timeout patterns as `scrape-news-articles.js`.

### Claude's Discretion
- Exact prompt template wording (Claude engineers the prompt)
- Retry logic and error handling for Claude API calls (e.g. rate limits, timeouts)
- Slugification logic for filenames
- How to handle duplicate story filenames (same company + same date)
- Git authentication method (HTTPS with stored credentials vs. SSH)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Existing Story Format
- `bioplastic-website/content/news/2024-10-25-blue-ocean-fiber-screw-caps-reach-cost-parity-with-plastic.md` — representative example of the target story format (frontmatter + 3-section body)
- `bioplastic-website/CLAUDE.md` — Hugo build instructions, frontmatter fields, content directory structure

### Schema
- `.planning/phases/01-supabase-setup/schema.sql` — `news` table definition and `change_status` CHECK constraint (must be altered to include `'published'`)

### Existing Code Patterns
- `scrape-news-articles.js` — Supabase client setup, pLimit concurrency, `.env.local` loading, `insertArticles()` upsert pattern — reuse these patterns in the Phase 4 script
- `.env.local` — Supabase credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY already present); ANTHROPIC_API_KEY will need to be added

### Phase 3 Output Contract
- `.planning/phases/03-daily-article-scraper/03-03-PLAN.md` — Phase 4 contract: fields guaranteed to be present in `news` table rows (title, url, published_at, summary, full_content, source_url, source_name, company, change_status)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `scrape-news-articles.js`: Supabase client init, pLimit(4) concurrency, `.env.local` config loading, per-company error handling with try/catch. Reuse ~60% of the infrastructure.
- `bioplastic-website/` local clone: already authenticated to GitHub, `git push` works without additional setup.
- `/home/sven/Claude/.env.local`: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY already configured.

### Established Patterns
- Supabase query: `supabase.from('news').select(...).eq('change_status', 'new').order('published_at', { ascending: true }).limit(10)`
- Supabase update: `supabase.from('news').update({ change_status: 'published', summary: aiSummary }).eq('url', articleUrl)`
- Playwright User-Agent: `Mozilla/5.0 (Bioplasticsportal-NewsBot/1.0; +https://bioplasticsportal.com)` — reuse for source fetch fallback

### Integration Points
- Supabase `news` table: query for `change_status = 'new'`, update to `'published'` after story is pushed
- Supabase `companies` table: lookup `industry` by company name for `company_type` frontmatter field
- Claude API: `npm install @anthropic-ai/sdk` — not yet in package.json
- bioplastic-website git repo: write file → `git add` → `git commit -m "..."` → `git push origin main` from `/home/sven/Claude/bioplastic-website/`

</code_context>

<specifics>
## Specific Ideas

- The fixed category list comes from the existing stories taxonomy (grep confirmed): `Product Launch` (77 stories), `Partnerships` (44), `Plant Announcement` (41), `Investment & Funding` (34), `M&A` (24), `Regulatory & Policy` (6), `Market Analysis` (5), `Certifications` (5), `Financial Results` (3).
- The `summary` field in the Hugo frontmatter should be the same 50-word AI summary that gets written back to Supabase — single generation, two outputs.
- One git commit per batch run keeps the GitHub history clean (not 10 separate commits).

</specifics>

<deferred>
## Deferred Ideas

- **Writer personalities (3–4 styles)** — User wants different writing voices/styles for stories. Deferred to a refinement phase after Phase 4 core pipeline is working end-to-end.
- **Per-category section templates** — Custom H2 section names per story type (e.g. Funding stories get "## Deal Terms", "## Investors" instead of "## Product Innovation"). Deferred until core pipeline is stable.
- **Story storage in Supabase** — The AI-written story body is currently written only to GitHub. Could also store in a `blog_posts` or dedicated `stories` table in Supabase for future API access. Deferred to Phase 5+.

</deferred>

---

*Phase: 04-ai-newswriter-github-publisher*
*Context gathered: 2026-05-15*
