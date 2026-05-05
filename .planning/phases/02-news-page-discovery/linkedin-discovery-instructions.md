# Phase 2 / Plan 03 -- LinkedIn URL Discovery Runbook

## Why this is interactive (not automated)

Per CONTEXT.md D-03, LinkedIn discovery uses the user's own LinkedIn session via
`stickerdaniel/linkedin-mcp-server`. LinkedIn does not allow programmatic bulk
access. The MCP server has no built-in rate limiting. Driving lookups
interactively from Claude Code lets the user pace requests, watch for captcha
prompts, and stop immediately if LinkedIn flags the session.

Target: ~50 companies in the first session, more in follow-up sessions over the
week. **Do NOT batch-loop all 182 in one go.**

## Prerequisites

- `uvx` (uv) installed -- required by the MCP server
- A LinkedIn account in good standing
- This repo cloned at `/home/sven/Claude` with `.env.local` containing
  `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`

## Step 1 -- Install uv/uvx (one-time)

Run from any shell:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
source $HOME/.local/bin/env
uvx --version
```

Expected: a version string like `uvx 0.x.y` printed to stdout. If the command
is not found, restart the shell or run `source ~/.bashrc`.

## Step 2 -- Authenticate the LinkedIn MCP (one-time)

```bash
uvx linkedin-scraper-mcp@latest --login
```

A browser window will open. Log in with your LinkedIn account. The session
cookie is persisted to `~/.linkedin-mcp/profile/`.

## Step 3 -- Register the MCP with Claude Code (one-time)

Add to `~/.claude.json` (or the equivalent MCP config) under `mcpServers`:

```json
{
  "mcpServers": {
    "linkedin": {
      "command": "uvx",
      "args": ["linkedin-scraper-mcp@latest"],
      "env": { "UV_HTTP_TIMEOUT": "300" }
    }
  }
}
```

Restart Claude Code so it picks up the new MCP. Confirm by running `/mcp` --
`linkedin` should appear in the list.

## Step 4 -- Drive the lookup loop in Claude Code

Open a fresh Claude Code session in `/home/sven/Claude` (with the LinkedIn MCP
registered) and paste the following prompt:

```
Use the linkedin MCP to find LinkedIn company page URLs for the next 25
companies in the Supabase `companies` table that still have
`linkedin_url IS NULL` AND `discovery_status = 'found'`. For each one:

1. Query Supabase to get the next batch of 25 companies (id, name, url).
   Use the @supabase/supabase-js client with credentials from .env.local.

2. For each company, call the linkedin MCP tool `get_company_profile`
   with the company name. Wait at least 5 seconds between calls.

3. Extract the LinkedIn company page URL from the tool response. The URL
   is typically in the `url`, `linkedin_url`, or `profile_url` field --
   inspect the first response to confirm the field name.

4. Update Supabase:
   supabase.from('companies').update({ linkedin_url: <url> }).eq('id', <id>)

5. Append the result to .planning/phases/02-news-page-discovery/linkedin-results.json:
   { id, name, linkedin_url, status: 'found' | 'not_found' | 'error',
     error_message?, timestamp }

6. If LinkedIn shows a captcha or "unusual activity" warning, STOP
   IMMEDIATELY. Do not retry until the next day.

Print a summary at the end: how many found, how many not_found, how many errored.
```

Run this prompt as many sessions as needed (one per day, ~25/session) to cover
the desired number of companies. The user does not need 100% coverage --
partial LinkedIn coverage is acceptable for Phase 2 success.

## Step 5 -- Init the results file

Before the first session, create the results file as an empty JSON array so
the LLM can append to it cleanly:

```bash
echo "[]" > .planning/phases/02-news-page-discovery/linkedin-results.json
```

(This is already done as part of Phase 2 plan execution.)

## Stopping conditions

Stop the entire LinkedIn discovery effort if any of these occur:

- LinkedIn shows a captcha
- LinkedIn temporarily restricts the account
- The MCP server returns errors for 3+ consecutive companies
- You have covered >= 50 companies (acceptable Phase 2 baseline)

Phase 3 will use the populated `linkedin_url` rows for LinkedIn post tracking
(when applicable). Companies without a `linkedin_url` are simply skipped --
no failure, no error.

## Verification

After each session, run:

```bash
cat .planning/phases/02-news-page-discovery/linkedin-results.json | python3 -c \
  "import json,sys; r=json.load(sys.stdin); \
   print('Total:', len(r)); \
   print('Found:', sum(1 for x in r if x['status']=='found')); \
   print('Not found:', sum(1 for x in r if x['status']=='not_found')); \
   print('Error:', sum(1 for x in r if x['status']=='error'))"
```

And in Supabase SQL Editor:

```sql
SELECT COUNT(*) AS with_linkedin
FROM companies
WHERE linkedin_url IS NOT NULL;
```

Phase 2 success threshold for LinkedIn: >= 25 companies populated.
(Full 182/182 is not required -- partial coverage is explicitly acceptable per D-03.)
