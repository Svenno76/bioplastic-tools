# Phase 3: Skill Implementation — Planning Summary

**Phase:** 03-skill-implementation  
**Plan Completed:** 2026-04-01  
**Status:** Ready for Execution  
**Duration Estimate:** 45-60 minutes  
**Complexity:** Medium (3 executable components, API integration, error handling)

---

## Objective

Create a fully functional `/image-gen` skill for Claude Code that:
1. Accepts a prompt from the user
2. Calls Vertex AI Imagen 3.0 API to generate image
3. Saves image to persistent storage (~/.claude/images/)
4. Displays image inline in Claude Code output
5. Handles errors gracefully (quota, timeout, invalid input)

## Plan Structure

**Type:** Execute (4 tasks, all parallelizable)  
**Wave:** Single wave (all independent, no task dependencies)  
**Autonomous:** 3 automation tasks + 1 verification checkpoint

### Task Breakdown

| # | Task | Type | Component | LOC Est. | Duration |
|---|------|------|-----------|----------|----------|
| 1 | Shell Skill Wrapper | auto | ~/.claude/skills/image-gen.sh | 80-100 | 15 min |
| 2 | Python Implementation | auto | ~/.claude/skills/image-gen.py | 250-300 | 20 min |
| 3 | Configuration & Registration | auto | ~/.claude/config/image-gen-config.json + dirs | 80-120 | 10 min |
| 4 | Verification Checkpoint | checkpoint:human-verify | 7 test scenarios | Manual | 10-15 min |

**Total Estimated:** ~50-60 minutes (including verification)

## Key Integration Points

**From Phase 1 (Google Cloud Setup):**
- GCP_PROJECT_ID=claude-code-491112
- GCP_REGION=europe-central2
- Application Default Credentials configured

**From Phase 2 (SDK Setup & Testing):**
- Python venv with all dependencies (google-cloud-aiplatform 1.144.0, requests, etc.)
- REST API endpoint verified and documented
- Bearer token generation pattern tested
- Error handling examples (quota 429, timeout, auth 401)
- Base64 image decoding pattern

## Implementation Pattern

```
User Input: /image-gen "a serene landscape"
    ↓
image-gen.sh (shell wrapper)
    ├─ Parse prompt and arguments
    ├─ Validate prompt (non-empty, <1000 chars)
    ├─ Source Python venv
    └─ Call image-gen.py
         ↓
image-gen.py (Python implementation)
    ├─ Load GCP_PROJECT_ID, GCP_REGION from .env.local
    ├─ Acquire Bearer token via google.auth.default()
    ├─ Call Vertex AI REST API
    ├─ Decode base64 image response
    ├─ Save to ~/.claude/images/{timestamp}_{hash}.png
    └─ Output success + markdown display syntax
         ↓
Claude Code Output
    ├─ Success message
    ├─ Image path
    └─ Inline image display: ![Generated Image](path)
```

## Error Handling Coverage

**Exit codes defined:**
- 0: Success (image generated, saved, displayed)
- 1: Transient/configuration error (quota, timeout after retries, auth, server error)
- 2: Invalid input (empty prompt, too long)
- 124: Timeout (after 3 × 120s attempts)

**Specific error scenarios addressed:**
- Empty prompt → "Prompt cannot be empty" (exit 2)
- Prompt >1000 chars → "Prompt too long" (exit 2)
- Missing .env.local → "GCP configuration missing" (exit 1)
- Auth failure → "Check GCP credentials" (exit 1)
- API 429 (quota) → "API quota exceeded. Try again later." (exit 1)
- API 400 (bad request) → "Invalid prompt" (exit 1)
- API 401 (unauthorized) → "Authentication failed" (exit 1)
- API 5xx → "API server error" (exit 1)
- Timeout → Auto-retry 3×, "Request timed out" (exit 124)
- Network error → "Network error: {details}" (exit 1)
- Unexpected response → "Unexpected API response format" (exit 1)

## File Structure Created

```
~/.claude/skills/
├── image-gen.sh              (executable shell wrapper)
└── image-gen.py              (executable Python implementation)

~/.claude/config/
├── image-gen-config.json     (centralized configuration)
└── image-gen-README.md       (configuration documentation)

~/.claude/images/
├── .gitignore                (prevent PNG commits)
└── [generated images stored here]

.planning/phases/03-skill-implementation/
├── 03-PLAN.md               (this execution plan)
├── 03-CONTEXT.md            (domain research and decisions)
└── 03-SUMMARY.md            (generated after execution)
```

## Success Criteria

All items must be verified at checkpoint:

✅ Skill invocable: `/image-gen "test"` executes  
✅ Image generated: Valid PNG saved to ~/.claude/images/  
✅ Image displayed: Inline in Claude Code output  
✅ Naming correct: {timestamp}_{hash}.png format  
✅ Error messages: Clear and actionable  
✅ Timeout handling: Retries 3×, succeeds or fails gracefully  
✅ Quota handling: Informs user "try again later"  
✅ Auth handling: Points to .env.local and gcloud setup  

## Execution Notes

**Prerequisites (assumed complete):**
- Phase 1: GCP project created, Vertex AI API enabled, .env.local configured
- Phase 2: Python venv at /home/sven/Claude/venv/ with all dependencies installed
- Current directory: /home/sven/Claude (repository root)

**Commands to execute plans:**
```bash
# After planning approval
/gsd:execute-phase 03-skill-implementation
```

**Expected Claude Code output after completion:**
```
/image-gen "a serene landscape with mountains"
SUCCESS
/home/sven/.claude/images/20260401_211500_a1b2c3d4.png
![Generated Image](/home/sven/.claude/images/20260401_211500_a1b2c3d4.png)
```

## Contingency Notes

**If verification fails:**

1. **Skill not found:** Check ~/.claude/skills/ directory exists and scripts executable
2. **Auth error:** Run `gcloud auth application-default login` and retry
3. **Image not saved:** Check ~/.claude/images/ writable, try creating test file
4. **Timeout:** Vertex AI API slow, retry after 2-3 minutes
5. **Quota exceeded:** Hit monthly limit (1000 images/month typical), try tomorrow

**Rollback if needed:**
- Remove ~/.claude/skills/image-gen.*  
- Remove ~/.claude/config/image-gen-config.json
- Remove ~/.claude/images/ (or archive first)
- Revert git commit if file changes staged

---

**Plan Location:** `.planning/phases/03-skill-implementation/03-PLAN.md`  
**Status:** Committed to git, ready for execution  
**Next Step:** Run `/gsd:execute-phase 03-skill-implementation`
