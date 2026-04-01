# Phase 3: Skill Implementation - Context

**Gathered:** 2026-04-01  
**Status:** Ready for execution  
**Source:** Phase 2 summary, test patterns, requirements F3.1-F3.5

## Domain

Phase 3 creates a fully functional `/image-gen` skill for Claude Code that leverages the Vertex AI setup (Phase 1) and tested REST API patterns (Phase 2) to provide seamless image generation within the Claude Code interface.

Success criteria: User can invoke `/image-gen "a serene landscape"` and receive a displayable PNG image saved to persistent storage with inline display in Claude Code.

## Key Decisions

### Skill Framework
- **Entry point:** Shell script wrapper at ~/.claude/skills/image-gen.sh
- **Implementation:** Python script at ~/.claude/skills/image-gen.py
- **Rationale:** Python handles complexity (auth, retry, error handling); shell provides CLI interface
- **Alternative considered:** Pure Python entry point (less transparent for skill discovery)

### API Integration Pattern
- **Use REST API** (not SDK generative_models) per Phase 2 decision
- **Rationale:** More explicit, better error handling, already verified working
- **Bearer token source:** google.auth.default() with credentials.refresh()
- **Endpoint:** https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/imagen-3.0-generate-001:predict

### Image Storage
- **Location:** ~/.claude/images/
- **Naming:** {timestamp}_{prompt_hash}.png
  - Timestamp: YYYYMMDD_HHMMSS (prevents collision)
  - Prompt hash: MD5(prompt)[:8] (human-readable + collision-free)
- **Rationale:** Persistent storage survives session exit; naming enables deduplication; .gitignore prevents accidental commits
- **Example:** 20260401_211500_a1b2c3d4.png

### Error Handling Strategy
- **Prompt validation:** Non-empty, max 1000 chars
  - Exit code 2: Invalid input (user error)
- **API quota (429):** "API quota exceeded. Try again later."
  - Exit code 1: Transient failure (user can retry)
- **Timeout (>120s):** Automatic retry up to 3 attempts
  - Exit code 124: Persistent timeout (user can try different prompt)
- **Auth failure (401):** "Check GCP credentials and .env.local"
  - Exit code 1: Configuration issue (user must fix setup)
- **Server error (5xx):** "API server error. Try again later."
  - Exit code 1: Transient (user can retry)

### Configuration Approach
- **Centralized config:** ~/.claude/config/image-gen-config.json
- **Environment variables:** GCP_PROJECT_ID, GCP_REGION from Phase 1's .env.local
- **Rationale:** Configuration separate from code enables testing and future updates without script changes
- **Extensibility:** Config includes retry settings, timeout, safety filter (can adjust without code changes)

### Inline Display Mechanism
- **Format:** Markdown image syntax `![Generated Image]({path})`
- **Path:** Absolute path to ~/.claude/images/{filename}.png
- **Rationale:** Claude Code markdown renderer displays local files inline
- **Alternative considered:** Base64-encoded data URLs (large, less performant)

## Claude's Discretion

- **Specific venv path:** Currently /home/sven/Claude/venv (user-specific)
  - Implementer may need to adjust based on actual system path
  - Task 1-2 document how to verify venv path dynamically if needed
  
- **Skill directory discovery:** Assumes ~/.claude/skills/ (standard Claude Code location)
  - May differ in some Claude Code installations
  - Task 3 includes verification for manifest/registry if exists

- **Timeout duration:** 120 seconds chosen based on Phase 2 testing (API latency ~8-10s)
  - Provides buffer for network delays without excessive wait
  - Implementer may adjust based on production performance data

- **Prompt length limit:** 1000 characters (Imagen API acceptable)
  - Implementer may reduce if generating lower-quality images (very long prompts)

## Canonical References

**Executors MUST read:**
- `.planning/ROADMAP.md` — Phase 3 goal in project context
- `.planning/REQUIREMENTS.md` — F3.1-F3.5 feature requirements
- `.planning/phases/02-sdk-setup-testing/02-SUMMARY.md` — Tested API patterns, Bearer token flow
- `/home/sven/Claude/test_vertex_image_generation.py` — Reference implementation (lines 85-167)
- `.planning/phases/03-skill-implementation/03-PLAN.md` — Detailed execution plan (this file)

**Phase 1 outputs available:**
- `.env.local` with GCP_PROJECT_ID and GCP_REGION
- Application Default Credentials at ~/.config/gcloud/application_default_credentials.json

**Phase 2 outputs available:**
- venv at /home/sven/Claude/venv/ (ready to activate)
- requirements.txt with all dependencies pinned
- test_vertex_image_generation.py showing working API call pattern

## Integration Points

### From Phase 1
- GCP_PROJECT_ID=claude-code-491112
- GCP_REGION=europe-central2
- ADC credentials at ~/.config/gcloud/application_default_credentials.json

### From Phase 2
- Python 3.10+ venv with google-cloud-aiplatform 1.144.0
- Verified REST API endpoint and request/response structure
- Bearer token generation pattern using google.auth.default()
- Error handling patterns for quota, timeout, invalid input

### To Phase 4+ (Future)
- Phase 3 produces working /image-gen skill (ready for optimization)
- Phase 4 will add: help documentation, edge case handling, additional prompts, testing suite
- Phase 4+ must plan Imagen→Gemini migration before June 30, 2026 (Imagen deprecation)

## Open Questions for Planning

1. **Claude Code skill discovery:** Does Claude Code auto-discover files in ~/.claude/skills/ or require registration?
   - Plan Task 3 checks for manifest/registry and adds entry if needed
   
2. **Image persistence across sessions:** Should images persist indefinitely or be auto-cleaned?
   - Plan assumes persistent storage; Task 2 includes 30-day retention config (optional)
   
3. **Concurrency:** Can multiple `/image-gen` requests run simultaneously?
   - Plan assumes one at a time; shell wrapper could be enhanced for concurrent requests
   
4. **Markdown display:** Does Claude Code render markdown ![](path) as inline image?
   - Plan assumes yes based on standard Claude markdown support
   - Verification checkpoint will confirm

## Risk Considerations

| Risk | Probability | Mitigation | Contingency |
|------|------------|-----------|-------------|
| venv path differs per system | Medium | Task 1 uses absolute path /home/sven/Claude/venv; docs note location may vary | Implementer updates path in script |
| Bearer token refresh fails | Low | error handling catches auth failures; clear error message shown | User re-runs `gcloud auth application-default login` and retries |
| Image API quota exceeded | Low | Error message suggests retry later; typical quota 1000 images/month | Plan has room for ~100 test invocations |
| Claude Code skill framework differs | Low | Task 3 checks for manifest/registry; adapts if needed | Fallback: document manual skill registration steps |
| Timeout on slow network | Low | 120s timeout reasonable for typical API latency; retry up to 3x | User can try again or check network |
| Image directory not writable | Very low | Plan creates ~/​.claude/images with mkdir -p; error handling catches permission failures | User checks permissions on ~/.claude/ |

---

**Last updated:** 2026-04-01 — Planning phase complete, ready for execution
