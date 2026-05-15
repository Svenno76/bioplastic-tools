# Phase 4: AI Newswriter + GitHub Publisher — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-15
**Phase:** 04-ai-newswriter-github-publisher
**Areas discussed:** Story format & length, Frontmatter fields, Publishing gate & batch cap, Prompt input strategy

---

## Story Format & Length

| Option | Description | Selected |
|--------|-------------|----------|
| Short: ~150 words | Match existing bioplastic-website stories. Tight intro + 2 short sections. | ✓ |
| Medium: ~300–400 words | More context, better SEO, more sections. | |
| Claude decides | Judge length from available source material. | |

**User's choice:** Short ~150 words, matching existing content.
**Notes:** User also requested 3–4 different writer personalities for a future refinement phase. Noted as deferred idea.

---

## Story Template

| Option | Description | Selected |
|--------|-------------|----------|
| Follow existing template exactly | Lead + 3 H2 sections + Source. Consistent with existing content. | ✓ |
| Claude chooses sections per story | Sections match story type naturally. | |
| No sections, flowing paragraphs | Cleaner prose, diverges from existing style. | |

**User's choice:** Follow existing template exactly for all story types for now.
**Notes:** User wants to revisit per-category template formats (M&A, financials, funding, partnerships, etc.) in a later refinement. Noted as deferred.

---

## Frontmatter — Category Field

| Option | Description | Selected |
|--------|-------------|----------|
| Claude infers from article text | Most accurate, no extra data needed. | |
| Fixed list, Claude picks from it | Consistent taxonomy. | ✓ |
| Leave empty / Claude decides | Least consistent. | |

**User's choice:** Fixed list. List confirmed from existing stories: Product Launch, Partnerships, Plant Announcement, Investment & Funding, M&A, Regulatory & Policy, Market Analysis, Certifications, Financial Results.

---

## Frontmatter — company_type Field

| Option | Description | Selected |
|--------|-------------|----------|
| Look up from Supabase companies table | Consistent with existing company profiles. | ✓ |
| Claude infers from article text | May be inconsistent with Supabase. | |
| Leave empty | Simpler, less metadata. | |

**User's choice:** Look up from Supabase companies table (industry field).

---

## Publishing Gate & Batch Cap

| Option | Description | Selected |
|--------|-------------|----------|
| Cap at 10 per run | Prevents flooding on first run. | ✓ |
| Cap at 25 per run | Faster catch-up. | |
| No cap | Fully automated, fastest. | |

**User's choice:** Cap at 10 per run.

---

## Post-publish Status

| Option | Description | Selected |
|--------|-------------|----------|
| Set change_status to 'published' | Clear distinction, requires schema migration. | ✓ |
| Set change_status to 'unchanged' | No schema change, loses published/pending distinction. | |

**User's choice:** 'published' — schema migration required.

---

## Prompt Input Strategy

| Option | Description | Selected |
|--------|-------------|----------|
| Title + full_content if available, else title + summary | Maximizes material for Claude. | ✓ |
| Title + URL only | Minimal, may produce generic stories. | |
| Title + summary always | Consistent but ignores richer scraped content. | |

**User's choice:** Title + full_content if available, else title + summary.

---

## Source Fetch Fallback

| Option | Description | Selected |
|--------|-------------|----------|
| Yes — fetch source URL when content is thin | Better story quality, small latency added. | ✓ |
| No — write from scraped data only | Simpler, no extra HTTP calls. | |

**User's choice:** Fetch source URL when full_content is null AND summary ≤ 20 words.

---

## Claude's Discretion

- Exact Claude prompt template wording
- Retry logic for Claude API (rate limits, timeouts)
- Slugification of filenames
- Git authentication method
- Duplicate filename handling

## Deferred Ideas

- Writer personalities (3–4 styles) — future refinement phase
- Per-category section templates (M&A, funding, partnerships etc.) — future refinement phase
- Story storage in Supabase — Phase 5+ consideration
