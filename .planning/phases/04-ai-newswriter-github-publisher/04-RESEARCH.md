# Phase 4: AI Newswriter + GitHub Publisher — Research

**Researched:** 2026-05-15
**Domain:** Anthropic SDK (Node.js), Hugo markdown generation, Git publishing pipeline
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Story Format & Length**
- D-01: Target length ~150 words per story — matching the existing stories in `bioplastic-website/content/news/`
- D-02: Follow the existing 3-section template: lead paragraph + `## [Section 1]` + `## [Section 2]` + `## Source`. Section headings match the existing pattern. Keep this format consistent across all story types for now.

**Hugo Frontmatter**
- D-03: `category` — Claude picks from fixed list: `Product Launch`, `Partnerships`, `Plant Announcement`, `Investment & Funding`, `M&A`, `Regulatory & Policy`, `Market Analysis`, `Certifications`, `Financial Results`. Claude infers best match from article content.
- D-04: `company_type` — look up from Supabase `companies` table (`industry` column), matched by company name. If not found, leave empty.
- D-05: `tags` — array of company name(s) mentioned in the article.
- D-06: `company` — array of company name(s) from the article.
- D-07: `summary` — 50-word AI-written summary. Generated in the same call as the story body, written back to Supabase.
- D-08: `source` — the `source_url` field from the Supabase news row.
- D-09: `draft: false` — publish immediately.
- D-10: Filename format: `YYYY-MM-DD-slug.md` where slug is kebab-case from the story title, written to `bioplastic-website/content/news/`.

**Publishing Gate & Batch Cap**
- D-11: Cap at 10 articles per run, processing oldest `change_status = 'new'` articles first (`ORDER BY published_at ASC LIMIT 10`).
- D-12: After a story is pushed to GitHub, set `change_status = 'published'` on that row in Supabase. Requires schema migration: ALTER the `news` table CHECK constraint to include `'published'`.
- D-13: Write story markdown to local clone at `/home/sven/Claude/bioplastic-website/content/news/`, then `git add`, `git commit`, `git push`. One commit per batch run. Remote is `https://github.com/Svenno76/bioplastic-website.git`.

**Prompt Input Strategy**
- D-14: Use `title + full_content` if `full_content` is not null and > 100 chars. Otherwise fall back to `title + summary`.
- D-15: If `full_content IS NULL` AND `summary` <= 20 words, attempt a fetch of `source_url` to get full article text before prompting Claude.

### Claude's Discretion
- Exact prompt template wording
- Retry logic and error handling for Claude API calls
- Slugification logic for filenames
- How to handle duplicate story filenames (same company + same date)
- Git authentication method (HTTPS with stored credentials vs. SSH)

### Deferred Ideas (OUT OF SCOPE)
- Writer personalities (3-4 styles)
- Per-category section templates (custom H2 names per story type)
- Story storage in Supabase (`blog_posts` or `stories` table)
</user_constraints>

---

## Summary

Phase 4 builds a Node.js script (`write-news-stories.js`) that reads `change_status = 'new'` articles from Supabase, sends each to the Claude API for story generation, writes the resulting Hugo markdown files to the local `bioplastic-website` clone, then publishes the batch with a single `git push`. The script reuses the established patterns from `scrape-news-articles.js` (Supabase client, dotenv, error handling).

The Anthropic Node.js SDK (`@anthropic-ai/sdk`) is not yet installed in this project. It is the standard client library and handles authentication, retries, and rate limit errors automatically. The recommended model for this cost-sensitive, high-volume text generation task is **`claude-haiku-4-5`** — the fastest and cheapest current model at $1/$5 per million input/output tokens, sufficient for structured 150-word story generation from article summaries.

**CRITICAL BLOCKER IDENTIFIED:** The `bioplastic-website` git credential store is empty (`.git-credentials` exists but is zero bytes). A dry-run `git push` fails with "Invalid username or token." SSH is also not configured for GitHub on this machine. The plan **must** include a Wave 0 step to establish a GitHub Personal Access Token (PAT) and store it in the credential helper before any push can succeed.

**Primary recommendation:** Install `@anthropic-ai/sdk`, add `ANTHROPIC_API_KEY` and `GITHUB_TOKEN` to `.env.local`, set the repo URL to `https://<token>@github.com/Svenno76/bioplastic-website.git` (or configure credential store) as part of Wave 0 setup.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@anthropic-ai/sdk` | 0.96.0 | Anthropic API client | Official SDK; handles auth headers, retries, type safety |
| `@supabase/supabase-js` | ^2.103.0 | Supabase queries & updates | Already installed; reuse Phase 3 client pattern |
| `dotenv` | ^17.3.1 | Load `.env.local` | Already installed; established project pattern |
| `node-fetch` | ^2.7.0 | Source URL fallback fetch (D-15) | Already installed; CJS-compatible v2 |

[VERIFIED: npm registry — `@anthropic-ai/sdk` 0.96.0 published 2026-05-13]
[VERIFIED: package.json — all other packages already installed]

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `p-limit` | ^4.0.0 | Concurrency cap for Claude calls | Already installed; reuse from scraper — cap at 3 concurrent Claude calls to avoid rate limits |
| `fs` / `path` | built-in | Write markdown files | File creation for Hugo stories |
| `child_process.execSync` | built-in | `git add / commit / push` | One-liner shell invocation from Node |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `child_process.execSync` for git | `@octokit/rest` GitHub API | Octokit v22 is available and would avoid git credential issues entirely — use GitHub Contents API to create/update files directly with a PAT. More reliable than local git push if credentials are tricky. |
| `claude-haiku-4-5` | `claude-sonnet-4-6` | Sonnet is 3x more expensive ($3/$15 vs $1/$5) but higher quality. For 150-word structured stories, Haiku is sufficient. |

**Installation:**
```bash
npm install @anthropic-ai/sdk
```

**Version verification:** `@anthropic-ai/sdk` 0.96.0 confirmed via `npm view @anthropic-ai/sdk version` on 2026-05-15.

---

## Architecture Patterns

### Recommended Project Structure

```
write-news-stories.js     # Main Phase 4 script
bioplastic-website/
  content/news/
    YYYY-MM-DD-slug.md    # Generated story files (one per article)
.env.local                # Add ANTHROPIC_API_KEY, GITHUB_TOKEN here
```

### Pattern 1: Anthropic Client Initialization

**What:** Initialize client from `ANTHROPIC_API_KEY` env var (SDK reads it automatically).
**When to use:** Always — the SDK default behavior.

```javascript
// Source: platform.claude.com/docs/en/api/sdks/typescript
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({
  // apiKey defaults to process.env.ANTHROPIC_API_KEY
  maxRetries: 3,
  timeout: 30 * 1000  // 30s — our stories are short, default 10m is excessive
});
```

[CITED: platform.claude.com/docs/en/api/sdks/typescript]

### Pattern 2: messages.create with system prompt

**What:** Single API call generates both the story body and the 50-word summary (D-07).
**When to use:** For each article — combine story + summary in one call to minimize cost.

```javascript
// Source: platform.claude.com/docs/en/api/sdks/typescript
const response = await client.messages.create({
  model: 'claude-haiku-4-5',
  max_tokens: 1024,
  system: SYSTEM_PROMPT,   // role + format instructions
  messages: [{ role: 'user', content: articleContext }]
});

const responseText = response.content[0].text;
// Parse story body + summary from structured response
```

[CITED: platform.claude.com/docs/en/api/sdks/typescript]

### Pattern 3: Error Handling for API Calls

**What:** Catch `RateLimitError` separately from other `APIError` subclasses; log `_request_id` for debugging.
**When to use:** Wrapping every Claude API call.

```javascript
// Source: platform.claude.com/docs/en/api/sdks/typescript
const Anthropic = require('@anthropic-ai/sdk');

try {
  const response = await client.messages.create({ ... });
  // ...
} catch (err) {
  if (err instanceof Anthropic.RateLimitError) {
    // SDK retries 429 automatically (up to maxRetries=3)
    // If we still land here, sleep and retry manually
    await sleep(60000);
  } else if (err instanceof Anthropic.APIError) {
    console.error(`API error ${err.status}: ${err.name}, request_id: ${err._request_id}`);
    // Skip this article, mark as error in Supabase
  } else {
    throw err; // network error — let outer handler catch
  }
}
```

[CITED: platform.claude.com/docs/en/api/sdks/typescript — error table]

### Pattern 4: Supabase Schema Migration

**What:** ALTER the `news` table CHECK constraint to add `'published'` (D-12).
**When to use:** Wave 0 — must run before any article is processed.

```sql
-- Source: [VERIFIED: schema.sql] — current constraint is ('new', 'updated', 'unchanged')
ALTER TABLE news DROP CONSTRAINT IF EXISTS news_change_status_check;
ALTER TABLE news ADD CONSTRAINT news_change_status_check
  CHECK (change_status IN ('new', 'updated', 'unchanged', 'published'));
```

This must be executed via Supabase SQL editor or via the Supabase client before the main script runs.

### Pattern 5: Supabase Query (fetch articles) + Update (mark published)

```javascript
// Reuse from scrape-news-articles.js pattern
const { data: articles } = await supabase
  .from('news')
  .select('id, url, title, published_at, summary, full_content, source_url, source_name, company')
  .eq('change_status', 'new')
  .order('published_at', { ascending: true })
  .limit(10);

// After successful git push:
await supabase
  .from('news')
  .update({ change_status: 'published', summary: aiSummary })
  .eq('url', article.url);
```

[VERIFIED: codebase — scrape-news-articles.js line 188, CONTEXT.md D-11/D-12]

### Pattern 6: Git Publish (one commit per batch)

**What:** Write all story files, then a single `git add . && git commit && git push`.
**When to use:** After all stories in the batch are written to disk.

```javascript
const { execSync } = require('child_process');
const REPO_DIR = '/home/sven/Claude/bioplastic-website';

function gitPublish(storyFilePaths, articleCount) {
  const opts = { cwd: REPO_DIR, stdio: 'inherit' };
  execSync(`git add content/news/`, opts);
  execSync(`git commit -m "news: add ${articleCount} AI-written stories [skip ci]"`, opts);
  execSync(`git push origin main`, opts);
}
```

**Git authentication requirement (BLOCKER):** The remote URL uses HTTPS. The `.git-credentials` store is empty. Before running, either:
1. Set the remote URL with an embedded PAT: `git remote set-url origin https://<PAT>@github.com/Svenno76/bioplastic-website.git`
2. Or store credentials: `git credential approve` with username + PAT
3. Or add `GITHUB_TOKEN` to `.env.local` and use the Octokit REST API instead of local `git push`

[ASSUMED] Option 1 (embedded PAT in remote URL) is the simplest local setup. Option 3 (Octokit API) eliminates git credential dependency entirely.

### Pattern 7: Slugification

**What:** Convert story title to kebab-case filename slug.
**When to use:** Generating the `YYYY-MM-DD-slug.md` filename (D-10).

```javascript
function slugify(title) {
  return title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')      // remove special chars
    .replace(/[\s_]+/g, '-')       // spaces/underscores to hyphens
    .replace(/-+/g, '-')           // collapse multiple hyphens
    .replace(/^-|-$/g, '')         // trim leading/trailing hyphens
    .substring(0, 80);             // cap slug length
}
// Filename: `${dateStr}-${slugify(storyTitle)}.md`
```

**Duplicate filename collision:** If the same company produces two articles on the same date with similar titles, append a counter: `YYYY-MM-DD-slug-2.md`. Check `fs.existsSync()` before writing.

[ASSUMED] — slugification pattern based on standard Node.js convention; no external library needed.

### Pattern 8: Hugo Frontmatter Template

Based on the verified existing story format in `bioplastic-website/content/news/`:

```markdown
---
title: "Story Title Here"
date: 2026-05-15
draft: false
summary: "50-word AI-written summary of the story goes here."
tags: ["Company Name"]
category: "Product Launch"
company: ["Company Name"]
company_type: "Bioplastic Producer"
source: "https://source-url-from-supabase.com"
---

Lead paragraph — the 50-word summary repeated or slightly expanded as the opening.

## Section One

Body paragraph 1.

## Section Two

Body paragraph 2.

## Source

For more information, visit: [Company Name announcement](https://source-url)
```

[VERIFIED: bioplastic-website/content/news/2024-10-25-blue-ocean-fiber-screw-caps-reach-cost-parity-with-plastic.md]
[VERIFIED: bioplastic-website/CLAUDE.md — frontmatter field list]

### Anti-Patterns to Avoid

- **Generating a separate Claude call for the summary:** D-07 mandates one call produces both body + summary. Ask Claude to output a structured response (e.g., a delimiter-separated block) so both can be parsed from a single response.
- **One git commit per story:** D-13 mandates one commit per batch run.
- **Using `claude-opus-4-7` or `claude-sonnet-4-6` for basic story generation:** Both are 3–5x more expensive than `claude-haiku-4-5` and unnecessary for structured 150-word outputs.
- **Setting `max_tokens` too low:** 1024 tokens is sufficient (~750 words) for a 150-word story with 50-word summary and structured output markers. Do not set below 512.
- **Hardcoding the `company_type` lookup:** Must query Supabase `companies` table by name (D-04). Do NOT guess or hardcode.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| API retries + rate limit backoff | Custom retry loop | `@anthropic-ai/sdk` built-in `maxRetries` | SDK retries 429, 408, 409, 5xx automatically with exponential backoff |
| Supabase query + update | Raw `pg` queries | `@supabase/supabase-js` | Already installed; type-safe; handles auth |
| HTTPS GitHub push auth | Custom OAuth flow | GitHub PAT in remote URL or Octokit REST API | Standard approach; no library needed for PAT-in-URL |
| Markdown serialization | String template | Plain JS template literal | Hugo frontmatter is simple YAML; no need for `js-yaml` or similar |

**Key insight:** The Anthropic SDK handles the hard parts of API communication (retries, headers, timeouts). The main custom logic is the prompt template and the structured response parsing.

---

## Common Pitfalls

### Pitfall 1: Git Push Fails (Empty Credential Store)
**What goes wrong:** Script writes all files, then `git push` throws `Authentication failed`.
**Why it happens:** `.git-credentials` is empty; no stored GitHub token. [VERIFIED: dry-run git push 2026-05-15 — "Invalid username or token"]
**How to avoid:** Wave 0 task: store a GitHub PAT before running. Options: (a) embedded in remote URL, (b) `echo "https://user:PAT@github.com" >> ~/.git-credentials`, (c) switch to Octokit API.
**Warning signs:** `git push --dry-run` fails before Wave 1 starts.

### Pitfall 2: Claude Returns Non-Structured Response
**What goes wrong:** The prompt asks Claude to output story body AND summary, but Claude writes them together without a clear separator, making parsing fail.
**Why it happens:** LLMs need explicit output format instructions.
**How to avoid:** Instruct Claude to use a delimiter: e.g., `---SUMMARY---` then the 50-word summary, then `---STORY---` then the story body. Parse by splitting on those markers.
**Warning signs:** `responseText.split('---SUMMARY---').length !== 2`

### Pitfall 3: CHECK Constraint Rejects `'published'` Status
**What goes wrong:** Supabase `UPDATE SET change_status='published'` throws constraint violation error.
**Why it happens:** The `news` table CHECK constraint only allows `('new', 'updated', 'unchanged')`. [VERIFIED: schema.sql line 20]
**How to avoid:** Wave 0 task — run the ALTER TABLE migration before the script runs.
**Warning signs:** Supabase update returns `error.code === '23514'` (check constraint violation).

### Pitfall 4: `company_type` Lookup Finds No Match
**What goes wrong:** Story is written but `company_type` frontmatter is empty because the company name in the news article doesn't exactly match the `companies` table.
**Why it happens:** Article may have `company = ['NatureWorks']` but companies table has `name = 'NatureWorks LLC'`.
**How to avoid:** Use case-insensitive ILIKE lookup: `SELECT industry FROM companies WHERE name ILIKE '%<companyName>%' LIMIT 1`. Accept empty string as valid fallback (D-04 permits it).
**Warning signs:** All generated stories have empty `company_type`.

### Pitfall 5: Frontmatter YAML Injection
**What goes wrong:** Story title or company name contains a double-quote character that breaks the YAML frontmatter.
**Why it happens:** Hugo frontmatter is YAML; unescaped `"` in a quoted string is invalid.
**How to avoid:** Escape or sanitize title/company strings: replace `"` with `'` (or strip). The existing stories use `"` as the YAML string delimiter.
**Warning signs:** Hugo build fails with `YAML parse error`.

### Pitfall 6: Duplicate Filename Collision
**What goes wrong:** Two different articles from the same company on the same date produce the same slug.
**Why it happens:** Slugification of similar titles produces identical strings.
**How to avoid:** Check `fs.existsSync(filepath)` before writing. If collision, append `-2`, `-3`, etc.
**Warning signs:** `EEXIST` error on `fs.writeFileSync` (if using exclusive flag), or silent overwrite.

### Pitfall 7: Rate Limit on 10 Concurrent Haiku Calls
**What goes wrong:** Burst of 10 simultaneous Claude calls triggers a 429 Rate Limit error.
**Why it happens:** New API accounts have low rate limits (requests per minute).
**How to avoid:** Cap concurrency with `p-limit(3)` and add a short delay between calls (500ms–1s). The SDK's built-in retry handles individual 429s, but the p-limit cap prevents bursting.
**Warning signs:** Multiple `RateLimitError` instances logged in a single run.

---

## Code Examples

Verified patterns from official sources:

### Anthropic SDK — Basic Call Pattern
```javascript
// Source: platform.claude.com/docs/en/api/sdks/typescript [CITED]
const Anthropic = require('@anthropic-ai/sdk');
const client = new Anthropic({ maxRetries: 3, timeout: 30000 });

const response = await client.messages.create({
  model: 'claude-haiku-4-5',
  max_tokens: 1024,
  system: 'You are a bioplastics industry reporter...',
  messages: [{ role: 'user', content: articleContext }]
});
const text = response.content[0].text;
// response.usage = { input_tokens: N, output_tokens: N }
```

### Supabase — Fetch and Update Pattern
```javascript
// Source: VERIFIED codebase — scrape-news-articles.js + CONTEXT.md
const { data: articles } = await supabase
  .from('news')
  .select('id, url, title, published_at, summary, full_content, source_url, source_name, company')
  .eq('change_status', 'new')
  .order('published_at', { ascending: true })
  .limit(10);

await supabase
  .from('news')
  .update({ change_status: 'published', summary: aiSummary })
  .eq('url', article.url);
```

### Hugo Frontmatter Serialization
```javascript
// Source: VERIFIED — bioplastic-website/content/news/*.md
function buildFrontmatter({ title, date, summary, tags, category, company, companyType, source }) {
  const tagsYaml = JSON.stringify(tags);    // ["Company A", "Company B"]
  const companyYaml = JSON.stringify(company);
  return `---
title: "${title.replace(/"/g, "'")}"
date: ${date}
draft: false
summary: "${summary.replace(/"/g, "'")}"
tags: ${tagsYaml}
category: "${category}"
company: ${companyYaml}
company_type: "${companyType}"
source: "${source}"
---`;
}
```

### Schema Migration SQL
```sql
-- Source: VERIFIED — schema.sql line 20; CONTEXT.md D-12
ALTER TABLE news DROP CONSTRAINT IF EXISTS news_change_status_check;
ALTER TABLE news ADD CONSTRAINT news_change_status_check
  CHECK (change_status IN ('new', 'updated', 'unchanged', 'published'));
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `claude-3-haiku` (3.5) | `claude-haiku-4-5` | Late 2025 | Same price tier, better output quality |
| `claude-3-sonnet` | `claude-sonnet-4-6` | Feb 2026 | 1M context, 30-50% faster |
| HTTP direct calls | `@anthropic-ai/sdk` with built-in retries | 2024+ | Eliminates manual retry/backoff code |

**Deprecated/outdated:**
- `claude-sonnet-4-20250514` and `claude-opus-4-20250514`: deprecated, retiring 2026-06-15. Do not use.

[CITED: platform.claude.com/docs/en/about-claude/models/overview — deprecation warning]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `claude-haiku-4-5` produces acceptable quality 150-word structured stories | Standard Stack | Stories may be too thin or generic; swap to Sonnet 4.6 (+3x cost) |
| A2 | Embedded PAT in remote URL (`https://token@github.com/...`) is acceptable security tradeoff for a local dev script | Architecture Patterns P6 | If PAT is logged or exposed; mitigation: use Octokit API with env var instead |
| A3 | No dedicated slugification library needed; custom 80-char slug function is sufficient | Pattern 7 | Edge cases with Unicode company names in slugs |
| A4 | `p-limit(3)` with 500ms delay is sufficient to avoid Claude rate limits at the free/starter tier | Common Pitfalls P7 | Rate limit tier unknown; may need to reduce to p-limit(1) |
| A5 | Octokit REST API is available as a fallback for git push if PAT-in-URL is rejected | Don't Hand-Roll | If GitHub changes HTTPS auth requirements; SSH is the alternative |

---

## Open Questions

1. **GitHub authentication method**
   - What we know: `.git-credentials` is empty; dry-run push fails with auth error; SSH key `id_ed25519` is not added to GitHub account
   - What's unclear: Does the user have a GitHub PAT? Is there a preference for PAT-in-URL vs. Octokit API vs. SSH?
   - Recommendation: Plan Wave 0 includes a concrete auth setup step. Offer two paths: (a) user provides PAT → store in `.env.local` as `GITHUB_TOKEN`, script uses Octokit `@octokit/rest` to create/update files via API; (b) user provides PAT → `git remote set-url` with embedded token. Path (a) is cleaner and avoids local git credential management entirely.

2. **Claude API key availability**
   - What we know: `ANTHROPIC_API_KEY` is NOT in `.env.local` (only SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GCP_PROJECT_ID, GCP_REGION are present)
   - What's unclear: Does the user have an Anthropic API key? What tier/rate limits apply?
   - Recommendation: Wave 0 task: user adds `ANTHROPIC_API_KEY=sk-ant-...` to `.env.local`. Document where to get it (platform.claude.com/settings/keys).

3. **Prompt output format for body + summary in one call**
   - What we know: D-07 requires a single generation call for both story body and 50-word summary
   - What's unclear: Best delimiter strategy to reliably parse two outputs from one response
   - Recommendation: Use XML-style tags in the prompt: instruct Claude to output `<summary>...</summary>` then `<story>...</story>`. Parse with regex. More robust than delimiter splitting.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js 20+ | All | Yes | v20.20.2 | — |
| `@anthropic-ai/sdk` | Claude API calls | No | — | Must install: `npm install @anthropic-ai/sdk` |
| `ANTHROPIC_API_KEY` | Claude API auth | No | — | User must add to `.env.local` |
| `@supabase/supabase-js` | DB read/write | Yes | ^2.103.0 | — |
| `dotenv` | Config loading | Yes | ^17.3.1 | — |
| `node-fetch` (v2) | Source URL fallback (D-15) | Yes | ^2.7.0 | — |
| `p-limit` | Concurrency cap | Yes | ^4.0.0 | — |
| Git 2.34+ | Local git push | Yes | 2.34.1 | — |
| GitHub PAT | `git push` auth | No | — | Must set up: Option A (Octokit API) or Option B (credential store) |
| `bioplastic-website` local clone | File write + push | Yes | up-to-date | — |

**Missing dependencies with no fallback:**
- `@anthropic-ai/sdk` — must install before any API calls can be made
- `ANTHROPIC_API_KEY` — must add to `.env.local`
- GitHub PAT (authentication) — git push currently fails; plan must include auth setup

**Missing dependencies with fallback:**
- None beyond the above blockers.

---

## Validation Architecture

No automated test framework is configured (`workflow.nyquist_validation` not set — treated as enabled). However, this phase has no pre-existing test files and the validation strategy is integration-first:

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node.js built-in assertions (no Jest/Vitest configured) |
| Config file | none |
| Quick run command | `node write-news-stories.js --dry-run` (Wave 0 gap — implement dry-run flag) |
| Full suite command | `node write-news-stories.js --dry-run` then inspect generated `.md` files |

### Phase Requirements → Test Map

| Req | Behavior | Test Type | Automated Command | File Exists? |
|-----|----------|-----------|-------------------|-------------|
| Story generation | Claude returns valid structured output | integration smoke | `node write-news-stories.js --dry-run` | No — Wave 0 gap |
| Hugo frontmatter | Valid YAML + required fields present | unit inspection | grep/parse first generated .md | No — Wave 0 gap |
| Supabase update | `change_status='published'` after push | integration | SELECT after run | No — Wave 0 gap |
| Schema migration | `'published'` accepted in CHECK | manual | Supabase SQL editor | No — Wave 0 gap |
| Git push | New .md files appear on GitHub | integration | `git log origin/main` after run | No — Wave 0 gap |

### Sampling Rate
- **Per task commit:** Visual inspection of generated `.md` files (first run output)
- **Per wave merge:** Confirm Supabase `change_status='published'` for processed rows
- **Phase gate:** At least 1 story published successfully to GitHub, visible at bioplasticsportal.com

### Wave 0 Gaps
- [ ] `write-news-stories.js` — main script (does not exist yet)
- [ ] `ANTHROPIC_API_KEY` added to `.env.local`
- [ ] GitHub PAT authentication set up
- [ ] Schema migration executed: ALTER TABLE `news` CHECK constraint to add `'published'`
- [ ] `@anthropic-ai/sdk` installed

---

## Security Domain

Security enforcement is not explicitly disabled in config.json — treating as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | N/A — no user login |
| V3 Session Management | No | N/A |
| V4 Access Control | No | N/A — internal automation script |
| V5 Input Validation | Yes | Sanitize article titles/company names before embedding in YAML frontmatter |
| V6 Cryptography | No | N/A |
| V9 Communications | Yes | HTTPS for Claude API and GitHub; node-fetch enforces TLS |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| YAML injection via article title | Tampering | Escape `"` in all frontmatter string values before serialization |
| API key exposure in logs | Information Disclosure | NFR4.2: no API keys in console output; use redacted logging |
| GitHub PAT stored insecurely | Information Disclosure | Store in `.env.local` (gitignored); do NOT embed in script source |
| Prompt injection from article content | Tampering | Treat article content as untrusted user data in the system prompt; instruct Claude to output only the requested story format |

---

## Sources

### Primary (HIGH confidence)
- `platform.claude.com/docs/en/api/sdks/typescript` — SDK install, messages.create, error types, retry config, timeout config
- `platform.claude.com/docs/en/about-claude/models/overview` — Current model IDs, pricing, deprecation warnings
- `bioplastic-website/content/news/*.md` — Verified existing story frontmatter format
- `bioplastic-website/CLAUDE.md` — Hugo project structure and frontmatter field list
- `scrape-news-articles.js` — Verified Supabase client pattern, p-limit usage, dotenv setup
- `.planning/phases/01-supabase-setup/schema.sql` — Verified `change_status` CHECK constraint
- `npm view @anthropic-ai/sdk version` — Verified 0.96.0 published 2026-05-13

### Secondary (MEDIUM confidence)
- `platform.claude.com/docs/en/api/getting-started` — API overview, rate limits description
- WebSearch results corroborating model naming (claude-haiku-4-5, claude-sonnet-4-6, claude-opus-4-7)

### Tertiary (LOW confidence — flagged in Assumptions Log)
- [ASSUMED] Slugification approach without external library
- [ASSUMED] PAT-in-URL as acceptable git auth mechanism
- [ASSUMED] `p-limit(3)` concurrency is safe for Haiku rate limits

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — SDK version verified via npm, other packages verified in package.json
- Architecture: HIGH — patterns cited from official SDK docs and verified from existing codebase
- Git auth blocker: HIGH — dry-run push failure verified directly on 2026-05-15
- Model selection: HIGH — pricing and model IDs verified from official model overview page
- Pitfalls: HIGH — YAML injection, constraint violation, and auth failure verified from real system state

**Research date:** 2026-05-15
**Valid until:** 2026-06-15 (model deprecations are stable; SDK API unlikely to change in 30 days)
