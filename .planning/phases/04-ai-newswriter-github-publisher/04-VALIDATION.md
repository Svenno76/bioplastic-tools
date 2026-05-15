---
phase: 4
slug: ai-newswriter-github-publisher
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-15
---

# Phase 4 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node.js built-in assertions (no Jest/Vitest configured) |
| **Config file** | none — Wave 0 installs `@anthropic-ai/sdk` |
| **Quick run command** | `node write-news-stories.js --dry-run` |
| **Full suite command** | `node write-news-stories.js --dry-run` then inspect generated `.md` files |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run `node write-news-stories.js --dry-run`
- **After every plan wave:** Run `node write-news-stories.js --dry-run` then inspect generated `.md` files
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 0 | D-12 | T-04-01 | Schema migration adds 'published' to CHECK constraint | manual | Supabase SQL editor — run ALTER TABLE | ❌ W0 | ⬜ pending |
| 04-01-02 | 01 | 0 | D-13 | — | GitHub PAT stored in .env.local (not script source) | manual | `cat .env.local \| grep GITHUB_TOKEN` | ❌ W0 | ⬜ pending |
| 04-02-01 | 02 | 1 | D-07/D-14 | T-04-02 | Claude returns structured output with XML tags | integration smoke | `node write-news-stories.js --dry-run` | ❌ W0 | ⬜ pending |
| 04-02-02 | 02 | 1 | D-03/D-04/D-05 | T-04-03 | Hugo frontmatter has all required fields | unit inspection | `grep -E "^(title|date|draft|summary|tags|category|company|source):" <first-story>.md` | ❌ W0 | ⬜ pending |
| 04-02-03 | 02 | 1 | D-11/D-12 | — | Supabase row updated to 'published' after push | integration | `SELECT change_status FROM news WHERE change_status='published' LIMIT 1` | ❌ W0 | ⬜ pending |
| 04-02-04 | 02 | 2 | D-13 | — | Git push succeeds; stories visible on GitHub | integration | `git log origin/main --oneline -1` after run | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `write-news-stories.js` — main script (does not exist yet)
- [ ] `ANTHROPIC_API_KEY` added to `.env.local`
- [ ] `GITHUB_TOKEN` added to `.env.local`
- [ ] GitHub PAT authentication configured (Octokit API or git credential store)
- [ ] `@anthropic-ai/sdk` installed: `npm install @anthropic-ai/sdk`
- [ ] Schema migration executed: ALTER TABLE `news` CHECK constraint to include `'published'`

*All Wave 0 gaps must be resolved before Wave 1 execution.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Schema migration applied | D-12 | Requires Supabase SQL editor or CLI | Run ALTER TABLE SQL from RESEARCH.md Pattern 4; verify with `SELECT constraint_name FROM information_schema.table_constraints WHERE table_name='news'` |
| GitHub PAT auth works | D-13 | Credential setup is one-time manual action | Run `git push --dry-run origin main` from `bioplastic-website/` — must succeed before Wave 1 |
| Stories live at bioplasticsportal.com | Phase goal | Requires Hugo build + deploy | Visit bioplasticsportal.com/news after push; verify new story appears |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
