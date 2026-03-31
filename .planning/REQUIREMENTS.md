# Vertex AI Image Generation Skill — Requirements

## Table Stakes (Must-Have)

- [ ] **R1** — Google Cloud project with Vertex AI API enabled
- [ ] **R2** — gcloud CLI installed and authenticated to user's GCP account
- [ ] **R3** — Python SDK (google-cloud-aiplatform) installed and functional
- [ ] **R4** — Image generation API calls succeed with Imagen model
- [ ] **R5** — Generated images display in Claude Code output
- [ ] **R6** — Generated images saved to local directory with naming scheme

## Features (Phased Delivery)

### Phase 1: Google Cloud Setup
- [ ] **F1.1** — Guide user through Google Cloud project creation
- [ ] **F1.2** — Enable Vertex AI API in the project
- [ ] **F1.3** — Document project ID for later use
- [ ] **F1.4** — Guide gcloud CLI installation
- [ ] **F1.5** — Execute `gcloud auth login` and verify authentication

### Phase 2: SDK Setup & Testing
- [ ] **F2.1** — Install google-cloud-aiplatform Python package
- [ ] **F2.2** — Create test script to verify Vertex AI connectivity
- [ ] **F2.3** — Test image generation with sample prompt
- [ ] **F2.4** — Confirm API responses and error handling

### Phase 3: Skill Implementation
- [ ] **F3.1** — Create `/image-gen` skill with prompt parameter
- [ ] **F3.2** — Implement image generation via Vertex AI API
- [ ] **F3.3** — Save generated images to `~/.claude/images/` or similar
- [ ] **F3.4** — Display image inline in Claude Code output
- [ ] **F3.5** — Add error handling for API failures, quota errors, timeout

### Phase 4: Polish & Documentation
- [ ] **F4.1** — Create skill help/documentation
- [ ] **F4.2** — Handle edge cases (empty prompts, very long prompts, etc.)
- [ ] **F4.3** — Add image metadata tracking (prompt, timestamp, size)
- [ ] **F4.4** — Test with various prompts and edge cases

## Success Criteria

- User can invoke `/image-gen "a serene landscape at sunset"` from Claude Code
- Image is generated via Vertex AI within 10-30 seconds
- Image displays inline in Claude output
- Image is saved to disk with clear naming
- All error cases handled gracefully with user-friendly messages

## Constraints

- **Google Cloud**: User's account, project-scoped quota limits
- **Cost**: Pay-per-call Imagen pricing applies (user responsible)
- **Authentication**: Assumes gcloud CLI properly authenticated
- **Python**: Requires Python 3.8+ environment

## Assumptions

- User has valid Google Cloud account with billing enabled
- User can create new GCP projects
- User's machine has Python 3.8+ installed
- Internet connectivity to Google Cloud APIs available

## Out of Scope (Explicitly Excluded)

- Custom model training
- Image editing/manipulation after generation
- Integration with other image services (DALL-E, Midjourney, etc.)
- Batch generation mode
- Web UI or dashboard for images

## Last Updated

2026-03-31 — Requirements defined from quick-path outline
