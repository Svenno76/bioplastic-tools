# Vertex AI Image Generation Skill

## Vision

Create a Claude Code skill that generates images using Google Vertex AI's Imagen model, invoked as `/image-gen [prompt]`. Generated images display in the Claude output and are saved locally for reuse.

## Core Capability

The skill bridges Claude Code and Google Vertex AI to make image generation a first-class operation within the assistant workflow — users can prompt for images inline without leaving Claude.

## User

Sven — user has existing Google Cloud account, familiar with CLI tools, wants direct API integration.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Full setup vs SDK-only | User prefers clear path with authentication; gcloud CLI provides canonical auth | Setup includes gcloud auth flow |
| Display + save both | Images useful inline AND for archival/reuse | Both implemented |
| Single invocation | Simple, predictable UX | `/image-gen [prompt]` only |

## Non-Negotiables

- Google Cloud credentials properly authenticated
- Images display inline in Claude Code output
- Generated images persisted locally with discoverable naming
- Error handling for API failures, quota limits

## Out of Scope (v1)

- Image editing/manipulation
- Multiple model support (Imagen focus)
- Batch generation
- Advanced parameters (size, style, etc. — MVP uses defaults)
- Web UI or dashboard

## Last Updated

2026-03-31 — Project initialized via GSD
