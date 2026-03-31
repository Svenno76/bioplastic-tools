# Phase 1: Google Cloud Setup - Context

**Gathered:** 2026-03-31
**Status:** Ready for planning
**Source:** Scope from ROADMAP.md + Research findings

## Domain

Phase 1 establishes a Google Cloud environment for Vertex AI image generation. This includes:
- Creating/verifying a GCP project
- Enabling the Vertex AI API
- Installing and authenticating gcloud CLI
- Documenting the project ID for downstream phases

Success criteria: `gcloud auth list` shows authenticated account, `gcloud config get-value project` returns valid project ID, and Vertex AI API shows as enabled in GCP Console.

## Decisions

### Project Setup
- **User has existing GCP account** — verify it's billing-enabled; create new project if preferred
- **Project ID discovery** — document after creation for use in Phase 2/3
- **Billing account** — MUST be active before APIs are functional; will fail silently otherwise
- **IAM permissions** — explicitly grant "Vertex AI User" role to authenticated account (common gotcha)

### API Enablement
- **Vertex AI API** — enable `aiplatform.googleapis.com` in GCP Console
- **Region selection** — set default region early (e.g., `us-central1`); many gcloud commands fail without it
- **Quotas** — note Imagen quota; doesn't require setup but document limits

### gcloud CLI
- **Installation** — use platform-native package manager (apt for Linux, brew for macOS, exe for Windows)
- **Authentication** — use user credentials (`gcloud auth login`) for development; sufficient for Phases 1-3
- **Application default credentials** — run `gcloud auth application-default login` for Python SDK authentication

### Deprecation Timeline (Critical)
- **Imagen models** — all versions shut down June 30, 2026 (~3 months from now)
- **Phase 3 migration note** — skill will use Imagen, but Phase 4+ must plan transition to Gemini image models
- **Implication for this phase** — no blocking concern; Phase 1-3 proceed as planned; Phase 4 adds migration planning

### Python Environment (Phase 2 Prerequisite)
- **Python 3.9+** required by google-cloud-aiplatform 1.143.0
- **Virtual environment** recommended to isolate dependencies
- **Installation method** — pip install google-cloud-aiplatform (not covered in Phase 1 but noted for readiness)

## Claude's Discretion

- Exact steps for GCP project creation (standard web UI process)
- Platform-specific gcloud installation commands (platform-dependent)
- Specific region choice (user can pick based on geography)
- Credential storage/security practices (defer to Phase 2 if needed)

## Canonical References

**Downstream agents MUST read:**

- `.planning/ROADMAP.md` — Phase 1 goal and success criteria
- `.planning/REQUIREMENTS.md` — F1.1–F1.5 feature breakdown for this phase
- `.planning/PROJECT.md` — Vision and non-negotiables (authentication, Google Cloud credentials)
- `.planning/phases/01-google-cloud-setup/01-RESEARCH.md` — Best practices, pitfalls, architecture patterns

## Open Issues for Planning

1. **Verification method** — How to confirm successful setup? (Recommend: gcloud auth list + gcloud config get-value project + test API call)
2. **Documentation storage** — Where to save project ID and credentials for Phase 2? (Recommend: local .env or config file, gitignore-d)
3. **Rollback strategy** — If setup fails, how to clean up? (GCP project deletion or API disable)

---

**Last updated:** 2026-03-31
