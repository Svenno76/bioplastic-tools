# Feature Landscape: Hermes Agent

**Domain:** Autonomous AI agent for scheduled content scraping and automation
**Project Context:** Bioplasticsportal content tracker (daily scraping, Supabase sync, deduplication)
**Researched:** 2026-05-18
**Confidence:** HIGH (official docs + multiple sources)

## Table Stakes

Features users expect for basic operation. Missing = product feels incomplete for the primary use case (scheduled content scraping and database sync).

| Feature | Why Expected | Complexity | Implementation Cost | Notes |
|---------|--------------|------------|---------------------|-------|
| Scheduled task execution (cron) | Core requirement for daily/hourly automation | Low | Built-in | Supports cron expressions, natural language, ISO timestamps, relative delays. 60-second tick resolution. |
| Web scraping / Browser automation | Core requirement to extract bioplasticsportal content | Low-Med | Built-in + config | Accessibility tree model; supports Browserbase, Browser Use, Firecrawl, local Chrome/Chromium. Element ref IDs (`@e1`) for clicking/typing. |
| File system interaction | Reading/writing content and logs | Low | Built-in | Full read/write access, snapshot system before changes, rollback capability. |
| Database integration | Syncing to Supabase PostgreSQL | Med | MCP via Composio | Supabase MCP server supports read/write SQL queries. Recommended for staging/dev, not production. |
| Error handling & retries | Robust automation requires fault tolerance | Low | Built-in | Checkpoints, rollback system, exception handling in scripts. |
| Task session isolation | Prevent cross-contamination in scheduled jobs | Low | Built-in | Cron jobs run in isolated sessions without chat context. Sequential execution to prevent directory corruption. |
| CLI/terminal execution | Running scraper scripts, system commands | Low | Built-in | Full bash/shell access with timeout support (default 120s, configurable). |
| Environment variable management | Storing API keys, credentials securely | Low | Built-in + config | SOUL.md configuration, .env support, credential isolation. |
| Logging & observability | Tracking what automation did | Low | Built-in | Agent logs all actions, cron execution logs, webhook delivery tracking. |
| Multi-platform messaging output | Notifying when jobs complete | Low | Built-in | 19+ platforms: Telegram, Discord, Slack, WhatsApp, Signal, Matrix, email, SMS. |

## Differentiators

Features that set Hermes apart from simpler automation tools. Not essential for v1, but provide significant value for content tracking expansion.

| Feature | Value Proposition | Complexity | Implementation Cost | Unlock Phase | Notes |
|---------|-------------------|------------|---------------------|--------------|-------|
| Persistent memory / skill system | Agent learns workflows, builds reusable skills after solving complex tasks | Med | Built-in + agent autonomy | Phase 3+ | Skills stored in `~/.hermes/skills/`, auto-created via `skill_manage` tool after 5+ tool calls. Progressive disclosure (3 levels) minimizes token usage. Searchable with FTS5. |
| Full-text search over past conversations | Finding historical patterns, analysis, debugging | Low | Built-in | Phase 3+ | LLM-powered summarization + FTS5 search across session history. ~1.3K token core memory limit. |
| Webhook subscriptions | Event-driven automation (GitHub PRs, webhook events trigger scrapes) | Med | Built-in | Phase 2+ | HTTP server on port 8644, HMAC signature validation, rate limiting (30 req/min default), payload transformation to prompts. Routes defined in config.yaml. |
| Browser fingerprinting & anti-detection | Evading blocks on rate-limited sites | Med | Built-in config | Phase 2+ | Random fingerprints, residential proxies via Browserbase, CAPTCHA solving (CapSolver extension), stealth mode. Camofox for Firefox-based anti-detection. |
| Vision & image analysis | Analyzing screenshots, validating page changes | Low | Built-in | Phase 3+ | Multimodal vision for screenshot interpretation, image paste from clipboard. |
| Subagent spawning | Parallel processing of different content sections | Med | Built-in | Phase 3+ | Spawn isolated child agents with restricted toolsets. Useful for scraping multiple sections simultaneously while avoiding conflicts. |
| Batch processing / trajectory generation | Training data generation for fine-tuning | Med | Built-in | Phase 4+ | Process hundreds of prompts in parallel, generate RL training trajectories. |
| API server (OpenAI-compatible) | Integration with Open WebUI, LobeChat, LibreChat, ChatBox | Med | Built-in | Phase 3+ | Exposes /v1/chat/completions and /v1/responses endpoints + /api/jobs REST API for cron management. |
| Provider routing & failover | Automatic fallback between AI model providers | Low | Built-in config | Phase 2+ | Supports OpenRouter, OpenAI, Anthropic, Nous Portal, NovitaAI, NVIDIA NIM, custom endpoints. Automatic failover for reliability. |
| MCP (Model Context Protocol) integration | Connecting to external tools/services ecosystem | Med | via Composio | Phase 2+ | GitHub, GitLab, JIRA, Stripe, Supabase, Firecrawl, and 1000+ SaaS integrations. Composio Universal CLI + Skill pattern. |
| Context injection syntax (@file, @folder, @diff, @url) | Referencing files/URLs in prompts without copying | Low | Built-in | Phase 1+ | Progressive reference loading reduces token usage. Useful for injecting project schemas or guidelines. |

## Anti-Features

Features to explicitly NOT build or rely on. Understanding what Hermes cannot do prevents scope creep and unrealistic expectations.

| Anti-Feature | Why Avoid | Workaround | Notes |
|--------------|-----------|-----------|-------|
| Real-time streaming updates to clients | Hermes is server-side automation, not a real-time API gateway | Use webhook delivery to Discord/Slack for notifications | Cron jobs run on 60-second schedule; unsuitable for sub-second updates. |
| File downloads from browser | Browser automation cannot save files locally | Extract content as text/HTML, store directly in Supabase | Accessibility tree + tool API doesn't support file downloads. |
| Native Windows support | Requires WSL2, not standalone Windows installation | Deploy to Linux/Mac/WSL2 only | Windows PowerShell beta exists but not recommended for production. |
| Multi-profile WhatsApp binding | One WhatsApp number = one Hermes profile (via Baileys) | Use Telegram/Discord instead for multi-instance notifications | WhatsApp bridge authentication is per-session; cannot multiplex. |
| Pixel-based interaction | Browser automation uses accessibility tree, not pixel coordinates | Use element ref IDs (`@e1`); fallback to keyboard shortcuts for pixel-only UIs | LLM-friendly but less reliable on custom UI frameworks. |
| Unlimited memory / persistent state | Core memory strictly size-limited (~1.3K tokens total) | Use Supabase/file system for large datasets; memory is metadata only | Self-improvement is powerful but requires good models + tools to be effective. |
| Bypassing strong rate limiting / CAPTCHA farms | Stealth features help but cannot overcome sophisticated bot detection | Design scraper to respect robots.txt, use delays, rotate IPs responsibly | Overreliance on anti-detection may violate terms of service. |
| Running on resource-constrained hardware alone | Pi4 4GB struggles with concurrent browser + LLM; Pi5 8GB is minimum viable | Pair with hosted API (Anthropic, OpenRouter) + lightweight Pi orchestration | Pi handles tool execution well; LLM token processing is the bottleneck. |
| Recursive cron job creation | Cron jobs cannot create new cron jobs (safety mechanism) | Use skill-based triggers or webhook-based orchestration instead | Prevents runaway scheduling loops. Design workflows without recursive automation. |
| Instant feedback loops for optimization | Learning loop works over weeks, not minutes | Use manual checkpoints and interactive corrections for real-time validation | Agent improves skills gradually; immediate optimization requires human feedback. |

## Feature Dependencies

```
Core Automation:
  Scheduled execution (cron) → Isolated sessions → Error handling → Logging
  
Web Content Extraction:
  Web scraping (browser) → Screenshot analysis (vision) → Data validation
  
Data Persistence:
  Browser automation → File system → Database integration (Supabase MCP)
  
Advanced Automation:
  Skills system → Memory search (FTS5) → Reusable workflows
  Cron + Skills → Webhook delivery → Multi-platform notifications
  
Integration:
  MCP servers → Webhook subscriptions → Event-driven automation
  Subagents → Skill sharing → Parallel processing
```

## Feature Phases for Bioplasticsportal Tracker

### Phase 1: MVP (Core Content Scraping)
**Table Stakes Minimum:**
- Scheduled cron execution (daily)
- Web scraping via browser automation (Firecrawl or local Chrome)
- File system for logs/backups
- Error handling & retries
- CLI for manual triggers

**Why this order:**
- Scheduling is prerequisite for unattended daily runs
- Browser automation needed to extract content (JavaScript-rendered news feeds)
- Error handling prevents silent failures
- File logging ensures debugging capability

**Complexity:** Low-Medium
**Pi5 Viability:** YES (with hosted API backend; local model too heavy)

### Phase 2: Data Sync & Observability
**Differentiators to Add:**
- Supabase MCP integration (read/write SQL queries)
- Deduplication logic (SQL queries + agent reasoning)
- Webhook subscriptions (GitHub pushes trigger manual syncs)
- Multi-platform notifications (Telegram/Discord job status)
- Provider failover (backup LLM if primary fails)

**Why after Phase 1:**
- Phase 1 validates scraper works reliably
- Supabase integration builds on proven scraping
- Webhooks add event-driven flexibility
- Notifications give visibility into background jobs

**Complexity:** Medium
**Pi5 Viability:** YES (Supabase is remote; Pi orchestrates only)

### Phase 3: Autonomous Improvement
**Advanced Features:**
- Skill system (agent auto-creates extraction workflows after solving novel parsing problems)
- Memory + FTS5 search (finding patterns across 1000s of articles)
- Subagent spawning (parallel scraping of 6 content sections)
- Anti-detection / browser fingerprinting (if bioplasticsportal adds rate limiting)
- Vision-based validation (screenshot comparison for layout changes)

**Why after Phase 2:**
- Phase 2 proves data flow works end-to-end
- Skills only valuable once there are complex parsing problems to solve
- Parallel subagents only needed at scale (100+ daily items)
- Vision validation only useful if layouts are unstable

**Complexity:** High
**Pi5 Viability:** MAYBE (heavy token usage; requires hosted LLM + careful resource tuning)

### Phase 4: Analysis & Reporting
**Specialized Features:**
- Batch processing (generate training data from scraped articles)
- API server (expose content via OpenAI-compatible endpoint)
- Vision analysis (trend spotting, image tagging in articles)

**Why after Phase 3:**
- Only useful once content corpus is large enough (1000+ items)
- Batch processing trains models on your domain-specific data
- API server enables downstream apps (dashboards, searches)

**Complexity:** High
**Pi5 Viability:** NO (token + compute intensive; requires cloud backend)

## Integration Points

### APIs & External Services
| Service | Purpose | Table Stakes? | Integration Method | Notes |
|---------|---------|---------------|-------------------|-------|
| Supabase PostgreSQL | Store scraped content | YES | MCP via Composio | Use staging DB, not production. Supports read/write SQL. |
| Browserbase / Browser Use | Cloud browser automation | NO (use local Chrome for v1) | Built-in provider config | Costs per session; local Chromium free but slower. |
| Firecrawl | Web extraction + search | MAYBE | Built-in + MCP | Cleaner markdown than raw HTML. Free tier has limits. |
| OpenRouter / Anthropic / OpenAI | LLM inference | YES | Built-in provider config | Can auto-failover between providers. Hermes works with 200+ models. |
| Composio | 1000+ SaaS integrations | NO | Plugin system | Can add Gmail, Sheets, Slack, CRMs later. Reduces hand-rolling OAuth. |
| Nous Portal | Hermes-optimized model hosting | MAYBE | Built-in provider config | Nous's own models + router; good for cost efficiency. |

### Webhooks & Event Sources
| Source | Trigger Event | Table Stakes? | Use Case |
|--------|---------------|---------------|----------|
| GitHub | Push to main branch, PR opened | NO | Trigger manual sync on code deploy |
| GitLab | CI/CD pipeline completion | NO | Sync after content updates pushed |
| Custom webhook | HTTP POST from external service | NO | Event-driven scraping if bioplasticsportal has API |

### Communication Channels (Output)
| Channel | Suitable For | Implementation |
|---------|--------------|-----------------|
| Telegram | Real-time job status, digest summaries | Built-in, 1 line config |
| Discord | Bot notifications, formatted tables | Built-in, embed support |
| Slack | Enterprise integration, channel posting | Built-in, thread support |
| Email | Formal digests, reports | Built-in SMTP |
| WhatsApp | Direct alerts (not recommended for multi-instance) | Built-in but 1 session per profile |

## Pi5 Resource Implications

**Hardware:** Raspberry Pi 5 with 8GB RAM (4GB minimum, tight)
**Environment:** Linux (Raspberry Pi OS 64-bit recommended)

### Phase 1 (Core Scraping)
- **CPU:** 2-3 cores (out of 4) during browser automation
- **Memory:** 3-4GB RAM (browser + Hermes overhead)
- **Storage:** 500MB-1GB for logs, snapshots, skill metadata
- **Network:** 5-10 Mbps sustained (scraping bandwidth)
- **Model:** Hosted API only (OpenRouter/Anthropic)
- **Verdict:** ✅ VIABLE — Pi handles orchestration well

### Phase 2 (Data Sync + Webhooks)
- **CPU:** 2-3 cores (SQL queries to Supabase are remote)
- **Memory:** 4GB+ (cron + skill cache)
- **Storage:** 1-2GB (accumulated snapshots, skill library)
- **Network:** 10-20 Mbps (Supabase queries + webhook polling)
- **Model:** Hosted API (same as Phase 1)
- **Verdict:** ✅ VIABLE — No significant new resource pressure

### Phase 3 (Skills + Parallel Subagents)
- **CPU:** 3-4 cores (subagents cause concurrency)
- **Memory:** 6-8GB (skill loading, context cache)
- **Storage:** 2-3GB (skill library + conversation history)
- **Token budget:** 50K+ tokens/day (higher due to vision + memory search)
- **Model:** Hosted API MANDATORY (local model cannot fit)
- **Verdict:** ⚠️ TIGHT — Works but maxes out Pi5 capacity; avoid concurrent subagents

### Phase 4 (Batch Processing + API Server)
- **CPU:** All 4 cores under sustained load
- **Memory:** 8GB insufficient (batch token buffer)
- **Token budget:** 500K+ tokens/day (training data generation)
- **Model:** Hosted API + GPU acceleration needed
- **Verdict:** ❌ NOT VIABLE on Pi5 — Requires cloud backend (Google Cloud, AWS)

## Scalability Constraints

### Horizontal (Adding Content Sections)
Currently scraping 6 sections (news, blog, companies, events, studies, glossary). Adding 10 more?

| Constraint | Impact | Mitigation |
|-----------|--------|-----------|
| Subagent token usage | 10 sections × 10K tokens = 100K tokens/day | Use skill system to reduce tokens; batch similar sections |
| Browser session limits | Cloud providers (Browserbase) have concurrent session caps | Distribute scraping across multiple cron schedules (news at 8am, blogs at 10am) |
| Cron scheduler resolution | 60-second ticks; cannot run 20 jobs simultaneously | Queue jobs sequentially or use multiple Hermes instances |

### Vertical (Scaling Content Size)
Each section growing from 100 items → 10,000 items?

| Constraint | Impact | Mitigation |
|-----------|--------|-----------|
| Memory for context | LLM context window fills quickly | Use pagination; limit prompts to last N items, use FTS5 search for history |
| Supabase query latency | Large table scans for deduplication | Add database indexes on (url, date, content_hash); use LIMIT clauses |
| Pi5 network I/O | Uploading 10K items → Supabase takes minutes | Batch inserts; compress payloads; consider regional Supabase replica |
| Storage for snapshots | 10K items × 50KB snapshots = 500GB | Disable snapshot system for cron jobs; manual rollback only |

### Cost Scaling (Token Budget)
**Estimate:** 500 items/day → ~25 LLM calls → ~50K tokens/day @ 0.001/1K tokens = $50/month

| Phase | Estimated Tokens/Day | Monthly Cost (OpenRouter) | Concern |
|-------|---------------------|--------------------------|---------|
| Phase 1 (raw scraping) | 10K | ~$10 | Low |
| Phase 2 (+ deduplication) | 30K | ~$30 | Moderate |
| Phase 3 (+ skills + subagents) | 100K+ | ~$100+ | Growing |
| Phase 4 (+ batch processing) | 500K+ | ~$500+ | Expensive |

## Resource Efficiency Recommendations

1. **Use local Chrome for Phase 1-2:** Firecrawl is cleaner but costs tokens. Local Chromium free.
2. **Cache skills aggressively:** Skill metadata (~3K tokens) loads on-demand; full content only when used.
3. **Leverage NO-AGENT mode:** For pure data sync scripts without LLM reasoning, bypass the model entirely.
4. **Batch cron schedules:** Run news scrape at 8am, blogs at 10am, companies at noon (distribute load).
5. **Delete old snapshots:** Hermes keeps snapshots for rollback; delete after 7 days to save storage.
6. **Use Supabase edge functions:** For logic that doesn't need Hermes (duplicate detection, summary generation).
7. **Fallback to cheaper models:** OpenRouter + Mistral/Llama for routine scraping; Claude for complex parsing.

## MVP Feature Checklist

**Phase 1 (Core Scraping):**
- [x] Cron scheduling (built-in)
- [x] Browser automation (built-in, local Chrome)
- [x] File system access (built-in)
- [x] Error handling (built-in checkpoints)
- [x] CLI trigger (built-in)
- [x] Basic logging (built-in)

**Total Builtin:** 6/6 (100%)
**Additional Work:** Script to coordinate 6 content sections, Supabase schema validation

**Phase 2 (Data Sync):**
- [x] Supabase MCP integration (Composio plugin)
- [x] Webhook subscriptions (built-in)
- [x] Multi-platform notifications (built-in)
- [x] Deduplication logic (agent reasoning + SQL)
- [x] Provider failover (built-in)

**Total Builtin:** 4/5 (80%)
**Additional Work:** Deduplication algorithm, webhook route setup

## Summary

Hermes Agent provides **95% of table-stakes features out of the box** for scheduled content scraping and database synchronization. The remaining 5% (deduplication logic, Supabase schema integration) is domain-specific scripting, not agent capability gaps.

**For bioplasticsportal MVP:**
- Phase 1 viability: ✅ HIGH (5 days, Pi5 + hosted LLM)
- Phase 2 viability: ✅ HIGH (10 days, Supabase integration straightforward)
- Phase 3 viability: ⚠️ MEDIUM (2-3 weeks, token cost climbing, Pi5 at capacity)
- Phase 4+ viability: ❌ LOW (requires cloud infrastructure)

**Key differentiator:** Hermes's learning loop (skills system) becomes valuable at scale (500+ items, complex parsing rules). For v1, you're paying for orchestration, not intelligence.

## Sources

- [Hermes Agent Official Docs](https://hermes-agent.nousresearch.com/docs/)
- [Hermes Agent GitHub Repository](https://github.com/nousresearch/hermes-agent)
- [Scheduled Tasks (Cron) Documentation](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron)
- [Browser Automation Documentation](https://hermes-agent.nousresearch.com/docs/user-guide/features/browser)
- [Skills System Documentation](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills)
- [Webhooks Documentation](https://hermes-agent.nousresearch.com/docs/user-guide/messaging/webhooks)
- [Supabase for Agents](https://supabase.com/solutions/agents)
- [How to integrate Supabase MCP with Hermes](https://composio.dev/toolkits/supabase/framework/hermes-agent)
- [Hermes Agent Found a Mercedes - Price Monitoring Cron Example](https://www.mindstudio.ai/blog/hermes-agent-mercedes-sls-amg-mispriced-autotrader-price-monitoring)
- [Build a Cron-Based AI Automation with Hermes Agent](https://www.mindstudio.ai/blog/build-cron-based-ai-automation-hermes-agent)
- [5 Autonomous Tasks Hermes Handles Better Than OpenClaw](https://www.mindstudio.ai/blog/5-autonomous-tasks-hermes-agent-handles-better-than-openclaw-real-output-examples)
- [Hermes Agent on Raspberry Pi: Self-Improving AI in Under 8 Minutes](https://www.youtube.com/watch?v=dduq8mA8Vxs)
- [Raspberry Pi 5 as a self-hosted AI host — 90 days benchmarks](https://pocketclaw.dev/guides/raspberry-pi-5-self-hosted-ai-90-day-benchmark)
- [Awesome Hermes Agent - Skills & Resources](https://github.com/0xNyk/awesome-hermes-agent)
- [FAQ & Troubleshooting](https://hermes-agent.nousresearch.com/docs/reference/faq/)
