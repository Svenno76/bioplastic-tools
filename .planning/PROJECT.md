# Bioplasticsportal Content Tracker

## Vision

Build an automated content indexing system that scrapes, tracks, and stores all bioplasticsportal.com content (news, blogs, company profiles, events, market studies, glossary) in Supabase, enabling full-text search and trend analysis across the bioplastics industry.

## Core Capability

A scheduled background job that crawls bioplasticsportal.com daily, extracts structured metadata and content, syncs it to Supabase, and provides a searchable index of industry developments in real-time.

## User

Sven — wants to monitor the bioplastics industry portal programmatically, track content updates, and build search/analysis capabilities on top of aggregated data.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Supabase backend | PostgreSQL + real-time, managed service, good for structured content | Use Supabase (not Firebase, not custom DB) |
| Full content tracking | All six sections valuable for comprehensive indexing | Track: News, Blog, Company Profiles, Events, Market Studies, Glossary |
| Scheduled automation | Monitoring need is continuous, not on-demand | Daily scheduled job via cron/scheduled task |
| Skill for interaction | User wants Claude Code integration | Create `/bioplasticsportal-sync` skill for manual triggers + scheduled execution |

## Non-Negotiables

- Supabase project provisioned and authenticated
- All content sections stored with proper schema (metadata + full content)
- Deduplication (no duplicate entries across syncs)
- Change tracking (detect new/updated/deleted content)
- Scheduled sync daily without manual intervention
- Error handling and logging

## Out of Scope (v1)

- Web UI dashboard
- Advanced analytics/reporting
- Content classification/tagging
- Multi-language support
- Real-time websocket updates
- Content transformation/enrichment
- Webhook integrations
- Cost optimization (caching strategies)

## Scope: Content Sections

| Section | Items | Type | Key Fields |
|---------|-------|------|-----------|
| News | Latest announcements | Text | Title, URL, Date, Summary, Content |
| Blog | Articles & analysis | Text | Title, URL, Date, Author, Content |
| Company Profiles | 188 organizations | Directory | Name, URL, Industry, Description |
| Events | 21+ conferences | Calendar | Title, Date, Location, URL, Description |
| Market Studies | Research reports | Documents | Title, URL, Date, Publisher, Summary |
| Glossary | Technical terms | Reference | Term, Definition, Related Terms |

## Success Criteria

- ✓ Supabase account and database configured
- ✓ Content schema designed and tables created
- ✓ Scraper script retrieves all content sections
- ✓ Scheduled job runs daily without manual trigger
- ✓ Skill provides manual sync and status check
- ✓ 100+ pieces of content successfully synced
- ✓ Change detection working (new/updated entries flagged)

## Last Updated

2026-04-01 — Initialized via GSD new-project workflow
