# Roadmap — Vertex AI Image Generation Skill

## Overview

Phased rollout from Google Cloud setup through skill polish. Following the quick path: account → API → CLI → SDK → skill.

**Total phases:** 4
**Execution mode:** Sequential (each phase unlocks next)
**Target delivery:** 4 working sessions

---

## Phase 1: Google Cloud Setup

**Goal:** Google Cloud project ready with Vertex AI API enabled and gcloud CLI authenticated.

**Scope:**
- Create/verify Google Cloud project
- Enable Vertex AI API
- Install gcloud CLI
- Authenticate with `gcloud auth login`
- Document project ID

**Success:** `gcloud auth list` shows authenticated account and `gcloud config get-value project` returns valid project ID.

**Effort:** 1 session (mostly waiting for API enablement)

---

## Phase 2: SDK Setup & Testing

**Goal:** Python environment configured, Vertex AI SDK installed, basic image generation verified.

**Scope:**
- Install google-cloud-aiplatform via pip
- Create test script for connectivity verification
- Execute test image generation
- Confirm API responses and error handling

**Success:** Test script successfully generates a test image via Vertex AI API.

**Effort:** 1 session

**Depends on:** Phase 1 complete

---

## Phase 3: Skill Implementation

**Goal:** `/image-gen` skill fully functional, generating and displaying images.

**Scope:**
- Create skill file in ~/.claude/skills/ or relevant location
- Implement image generation logic using Vertex AI API
- Image saving to persistent directory
- Inline display in Claude output
- Error handling for API failures, timeouts, quota limits

**Success:** `/image-gen "a serene landscape"` produces displayable image saved to disk.

**Effort:** 2 sessions

**Depends on:** Phase 2 complete

---

## Phase 4: Polish & Documentation

**Goal:** Skill is robust, documented, and handles edge cases.

**Scope:**
- Create help/documentation (--help, /help output)
- Handle edge cases (empty prompts, very long inputs, special characters)
- Add image metadata tracking (prompt, timestamp, generation time)
- Test suite with various prompts
- User-facing error messages

**Success:** Skill is documented, tested, and ready for regular use.

**Effort:** 1-2 sessions

**Depends on:** Phase 3 complete

---

## Backlog

Future enhancements (post-v1):
- [ ] Size/style parameters for generated images
- [ ] Image editing/transformation
- [ ] Multi-model support (DALL-E, Stable Diffusion, etc.)
- [ ] Batch generation mode
- [ ] Image history/gallery command
- [ ] Cost tracking per image

---

## Last Updated

2026-03-31 — Roadmap created from requirements
