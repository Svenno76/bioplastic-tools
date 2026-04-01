---
phase: 03-skill-implementation
plan: 01
type: execute
wave: 1
depends_on: []
files_modified: 
  - "~/.claude/skills/image-gen.sh"
  - "~/.claude/skills/image-gen.py"
  - "~/.claude/config/image-gen-config.json"
  - "~/.claude/images/.gitkeep"
autonomous: true
requirements: [F3.1, F3.2, F3.3, F3.4, F3.5]

must_haves:
  truths:
    - "User can invoke `/image-gen` command in Claude Code"
    - "User can provide prompt as parameter: `/image-gen \"a serene landscape\"`"
    - "Image generation via Vertex AI API completes within 120 seconds"
    - "Generated image saves to persistent directory (~/.claude/images/)"
    - "Generated image displays inline in Claude Code output"
    - "Invalid or empty prompts return helpful error message"
    - "Quota errors and timeouts handled gracefully with retry logic"
  artifacts:
    - path: "~/.claude/skills/image-gen.sh"
      provides: "Skill entry point for Claude Code CLI"
      min_lines: 50
      contains: "#!/bin/bash, argument parsing, error handling"
    - path: "~/.claude/skills/image-gen.py"
      provides: "Core image generation logic using Vertex AI REST API"
      min_lines: 200
      contains: "Bearer token, API call, image save, error handling"
    - path: "~/.claude/config/image-gen-config.json"
      provides: "Configuration: GCP_PROJECT_ID, GCP_REGION, API_ENDPOINT, IMAGE_DIR"
      contains: "project_id, region, storage_path, retry_settings"
    - path: "~/.claude/images/"
      provides: "Persistent storage for generated images"
      contains: "Timestamped PNG files: {timestamp}_{prompt_hash}.png"
  key_links:
    - from: "User invokes /image-gen"
      to: "image-gen.sh (shell wrapper)"
      via: "Claude Code skill dispatcher"
      pattern: "Claude Code → ~/.claude/skills/ directory lookup → image-gen.sh"
    - from: "image-gen.sh"
      to: "image-gen.py"
      via: "Python subprocess execution"
      pattern: "source venv/bin/activate && python image-gen.py \"$PROMPT\""
    - from: "image-gen.py"
      to: "Vertex AI REST API"
      via: "HTTP Authorization header with Bearer token"
      pattern: "Authorization: Bearer {access_token} from gcloud auth"
    - from: "Vertex AI API response"
      to: "Image file (PNG)"
      via: "base64 decoding and file write"
      pattern: "base64.b64decode(predictions[0]['bytesBase64Encoded'])"
    - from: "Image file"
      to: "Claude Code inline display"
      via: "File path output and markdown ![](path) syntax"
      pattern: "Print: ![Generated Image]({absolute_path})"

---

<objective>
Create fully functional `/image-gen` skill for Claude Code that generates images via Vertex AI Imagen API and displays them inline.

Purpose: Enable seamless image generation within Claude Code workflows; provide user-facing interface to Vertex AI Image Generation.

Output:
- `/image-gen` skill registered and invocable in Claude Code
- Working image generation with Vertex AI REST API
- Images persisted to ~/.claude/images/ with descriptive naming
- Inline image display in Claude Code markdown output
- Comprehensive error handling (quota, timeout, invalid input)
- Clear feedback for all success and failure cases
</objective>

<execution_context>
This plan assumes:
- Phase 1 (GCP setup) COMPLETE: `.env.local` contains GCP_PROJECT_ID and GCP_REGION
- Phase 2 (SDK testing) COMPLETE: Python venv exists, dependencies installed, REST API pattern verified
- User runs this on same machine where Phases 1-2 executed
- Claude Code skill framework: `~/.claude/skills/` directory with executable shell files
- User has Bearer token generation capability (from Phase 2 test_vertex_image_generation.py)
- Vertex AI Imagen API quota available (typical quota: 1000 images/month per project)

Critical assumptions:
- Application Default Credentials stored at ~/.config/gcloud/application_default_credentials.json (from Phase 2)
- venv location: /home/sven/Claude/venv/ (absolute path, not relative)
- Image storage writable: ~/.claude/images/ directory creatable by skill
- Claude Code recognizes skill if executable and in ~/.claude/skills/ directory
</execution_context>

<context>
@.planning/ROADMAP.md
@.planning/REQUIREMENTS.md
@.planning/PROJECT.md
@.planning/phases/01-google-cloud-setup/01-SUMMARY.md
@.planning/phases/02-sdk-setup-testing/02-SUMMARY.md
@/home/sven/Claude/test_vertex_image_generation.py
@/home/sven/Claude/.env.local
@/home/sven/Claude/requirements.txt
</context>

<interfaces>
Key interfaces and patterns from Phase 2 that Phase 3 implements:

**REST API Endpoint (from Phase 2 test)**
```
POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/imagen-3.0-generate-001:predict
```

**Authentication Pattern (from test_vertex_image_generation.py lines 52-68)**
```python
import google.auth
from google.auth.transport.requests import Request

# Get ADC credentials
credentials, project_id = google.auth.default()
credentials.refresh(Request())
access_token = credentials.token

# Use in Authorization header
headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
```

**Request/Response Contract (from test_vertex_image_generation.py lines 101-137)**
```python
request_body = {
    "instances": [{"prompt": "user's image description"}],
    "parameters": {
        "sampleCount": 1,
        "aspectRatio": "1:1",
        "safetyFilterLevel": "block_some"
    }
}

# Response structure
response_data = {
    "predictions": [{
        "bytesBase64Encoded": "iVBORw0KGgoAAAANSUh..."  # Base64-encoded PNG
    }]
}

# Decode and save
image_bytes = base64.b64decode(response_data["predictions"][0]["bytesBase64Encoded"])
with open(filepath, 'wb') as f:
    f.write(image_bytes)
```

**Environment Variables (from .env.local)**
```
GCP_PROJECT_ID=claude-code-491112
GCP_REGION=europe-central2
```

**Test Pattern (reference implementation)**
File: `/home/sven/Claude/test_vertex_image_generation.py` (312 lines)
- Uses REST API (not SDK generative_models)
- Handles base64 decoding
- Creates timestamped output directory
- Implements retry-safe timeout (120 seconds)
</interfaces>

<tasks>

<task type="auto">
  <name>Task 1: Create Shell Skill Wrapper</name>
  <files>~/.claude/skills/image-gen.sh</files>
  <action>
Create shell script that acts as the Claude Code skill entry point. This script:

1. **Parse command-line arguments** — Accept prompt as first argument or read from stdin
   - Handle quoted prompts: `/image-gen "a serene landscape"` → capture full string
   - Validate prompt not empty, provide error if missing
   - Show usage help if called with `--help` or `-h`

2. **Setup environment** — Initialize paths and variables
   - Set SKILL_DIR to script's directory (~/.claude/skills/)
   - Set PYTHON_SCRIPT to image-gen.py in same directory
   - Set VENV_PATH to /home/sven/Claude/venv (absolute path, per Phase 2)
   - Set IMAGE_STORAGE to ~/.claude/images

3. **Activate Python virtual environment**
   - Source /home/sven/Claude/venv/bin/activate (from Phase 2)
   - Verify venv activation succeeded (check $VIRTUAL_ENV)
   - Error if venv not found or activation fails

4. **Call Python implementation**
   - Execute: `python ~/.claude/skills/image-gen.py "$PROMPT"`
   - Pass prompt as quoted argument to preserve spaces and special characters
   - Capture stdout and stderr separately

5. **Handle execution results**
   - If exit code 0: Print success message with image path and markdown display syntax
   - If exit code 1: Print error message from stderr
   - If exit code 124: Handle timeout (print "Request timed out, try again")
   - If exit code 2: Handle invalid arguments from Python script

6. **Error handling** (before calling Python)
   - Check venv exists: `if [ ! -d "$VENV_PATH" ]`
   - Check image storage directory exists, create if needed: `mkdir -p ~/.claude/images`
   - Check GCP credentials available: `if [ ! -f ~/.config/gcloud/application_default_credentials.json ]`
   - Return helpful message if any prerequisite missing

Format: Standard bash script (#!/bin/bash), no external dependencies beyond Python/venv. Include error messages suitable for Claude Code output (clear, actionable).

Reference: No external framework required; pattern similar to other ~/.claude/skills/ scripts.
  </action>
  <verify>
    <automated>
# Verify script exists and is executable
test -x ~/.claude/skills/image-gen.sh && echo "Script executable"

# Verify script structure
grep -q "#!/bin/bash" ~/.claude/skills/image-gen.sh && \
grep -q "VENV_PATH" ~/.claude/skills/image-gen.sh && \
grep -q "PYTHON_SCRIPT" ~/.claude/skills/image-gen.sh && \
echo "Script has required variables"

# Verify error handling
grep -q "mkdir -p" ~/.claude/skills/image-gen.sh && \
grep -q "if \[ \! -d" ~/.claude/skills/image-gen.sh && \
echo "Script has directory checks"
    </automated>
  </verify>
  <done>
Shell wrapper script exists at ~/.claude/skills/image-gen.sh, is executable, correctly sources Python venv, and has error handling for missing prerequisites. Script validates prompt input and handles execution errors from Python subprocess.
  </done>
</task>

<task type="auto">
  <name>Task 2: Create Python Image Generation Implementation</name>
  <files>~/.claude/skills/image-gen.py</files>
  <action>
Create Python script that implements core image generation logic. This script:

1. **Accept prompt argument**
   - Read from sys.argv[1] (passed by shell wrapper)
   - Validate prompt: non-empty, reasonable length (max 1000 chars)
   - Return exit code 2 with error message if invalid
   - Example valid: "a serene landscape with mountains"
   - Example invalid: "" (empty), or 2000+ character string

2. **Load environment configuration**
   - Read from ~/.env.local: GCP_PROJECT_ID, GCP_REGION
   - Use os.getenv() with fallback to defaults from .env.local
   - Return error code 1 if either missing and not in environment
   - Load via dotenv.load_dotenv("~/.env.local") [already in requirements.txt]

3. **Acquire Bearer token**
   - Use google.auth.default() to get ADC credentials
   - Call credentials.refresh(Request()) to ensure fresh token
   - Extract: access_token = credentials.token
   - Catch exception: If auth fails, print "Authentication failed: {error}" and exit 1
   - Pattern from Phase 2 test (lines 52-68 of test_vertex_image_generation.py)

4. **Build REST API request**
   - Endpoint: `https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/imagen-3.0-generate-001:predict`
   - Headers: `{"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}`
   - Body (JSON):
     ```json
     {
       "instances": [{"prompt": "{user_prompt}"}],
       "parameters": {
         "sampleCount": 1,
         "aspectRatio": "1:1",
         "safetyFilterLevel": "block_some"
       }
     }
     ```

5. **Call Vertex AI API**
   - Use requests.post() with timeout=120 seconds
   - Retry logic: If timeout, retry up to 2 times (total 3 attempts, 120s each)
   - Catch requests.Timeout: Log "Request timed out" after 3 attempts, exit 124
   - Catch requests.ConnectionError: Log "Network error: {error}", exit 1
   - Check response.status_code:
     - 200: Success, continue to image extraction
     - 429: Quota exceeded, print "API quota exceeded. Try again later." and exit 1
     - 400: Invalid request, print "Invalid prompt: {response.text}" and exit 1
     - 401: Auth error, print "Authentication failed: check GCP credentials" and exit 1
     - 5xx: Server error, print "API server error (500+): retry later" and exit 1

6. **Extract and decode image**
   - Parse response JSON: response_data = response.json()
   - Extract base64: image_bytes = base64.b64decode(response_data["predictions"][0]["bytesBase64Encoded"])
   - Verify non-empty: if len(image_bytes) == 0, error
   - Catch KeyError: If response structure unexpected, print "Unexpected API response format" and exit 1

7. **Save image to persistent storage**
   - Create ~/.claude/images/ directory if missing: os.makedirs(os.path.expanduser("~/.claude/images"), exist_ok=True)
   - Generate filename: `{timestamp}_{prompt_hash}.png`
     - timestamp: datetime.now().strftime("%Y%m%d_%H%M%S")
     - prompt_hash: hashlib.md5(prompt.encode()).hexdigest()[:8]
     - Example: "20260401_211500_a1b2c3d4.png"
   - Write file: open(filepath, 'wb').write(image_bytes)
   - Verify file exists and has content: if filepath.exists() and filepath.stat().st_size > 0

8. **Output success result**
   - Print to stdout (captured by shell wrapper):
     ```
     SUCCESS
     {absolute_path_to_image}
     ![Generated Image]({absolute_path_to_image})
     ```
   - Absolute path example: `/home/sven/.claude/images/20260401_211500_a1b2c3d4.png`
   - Markdown syntax allows Claude Code to render image inline

9. **Handle all exceptions**
   - Catch all Exception not specifically handled
   - Log traceback to stderr (will appear in error output)
   - Print user-friendly message to stdout
   - Exit code 1 for all unhandled exceptions

10. **Dependencies and imports**
    - Already available from Phase 2 requirements.txt:
      - google.auth (google-cloud-core 2.5.1)
      - google.auth.transport.requests
      - requests (for HTTP calls)
      - python-dotenv (for .env.local loading)
      - base64, os, sys, json, hashlib, datetime, pathlib (stdlib)

Example execution pattern:
```
$ ~/.claude/skills/image-gen.py "a serene landscape"
SUCCESS
/home/sven/.claude/images/20260401_211500_a1b2c3d4.png
![Generated Image](/home/sven/.claude/images/20260401_211500_a1b2c3d4.png)
```

Example error pattern:
```
$ ~/.claude/skills/image-gen.py ""
exit code: 2
Error: Prompt cannot be empty
```

Reference implementation: Use test_vertex_image_generation.py (lines 85-167) as template for API call and error handling patterns. Adapt to accept single prompt from command line instead of hardcoded test prompt.
  </action>
  <verify>
    <automated>
# Verify script exists and is executable
test -x ~/.claude/skills/image-gen.py && echo "Script executable"

# Verify imports present
grep -q "import google.auth" ~/.claude/skills/image-gen.py && \
grep -q "import requests" ~/.claude/skills/image-gen.py && \
grep -q "from dotenv import load_dotenv" ~/.claude/skills/image-gen.py && \
echo "All required imports present"

# Verify core functions
grep -q "credentials.refresh" ~/.claude/skills/image-gen.py && \
grep -q "requests.post" ~/.claude/skills/image-gen.py && \
grep -q "base64.b64decode" ~/.claude/skills/image-gen.py && \
grep -q "os.makedirs" ~/.claude/skills/image-gen.py && \
echo "Core API and file operations present"

# Verify error handling
grep -q "429" ~/.claude/skills/image-gen.py && \
grep -q "timeout" ~/.claude/skills/image-gen.py && \
grep -q "ConnectionError" ~/.claude/skills/image-gen.py && \
echo "Error handling for quota, timeout, connection present"

# Verify exit codes
grep -q "exit(0)" ~/.claude/skills/image-gen.py && \
grep -q "exit(1)" ~/.claude/skills/image-gen.py && \
grep -q "exit(2)" ~/.claude/skills/image-gen.py && \
echo "All required exit codes implemented"
    </automated>
  </verify>
  <done>
Python implementation script exists at ~/.claude/skills/image-gen.py, is executable, implements full API call flow from Bearer token acquisition through image save. Handles quota errors (429), timeouts (120s retry 3x), invalid prompts (400), and auth errors (401). Saves images with timestamp and prompt hash naming. Success output includes markdown image display syntax.
  </done>
</task>

<task type="auto">
  <name>Task 3: Create Configuration File and Skill Registration</name>
  <files>~/.claude/config/image-gen-config.json</files>
  <action>
Create configuration file for skill settings and register skill with Claude Code framework:

1. **Create configuration JSON file** at ~/.claude/config/image-gen-config.json
   - Path: ~/.claude/config/ (create directory if missing)
   - Content structure:
     ```json
     {
       "skill": {
         "name": "image-gen",
         "description": "Generate images using Vertex AI Imagen API",
         "version": "1.0.0",
         "author": "Claude Code",
         "command": "image-gen"
       },
       "api": {
         "model": "imagen-3.0-generate-001",
         "endpoint_template": "https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/{model}:predict"
       },
       "generation": {
         "sample_count": 1,
         "aspect_ratio": "1:1",
         "safety_filter": "block_some",
         "max_prompt_length": 1000,
         "timeout_seconds": 120
       },
       "storage": {
         "directory": "~/.claude/images",
         "filename_format": "{timestamp}_{prompt_hash}.png",
         "retention_days": 30
       },
       "retry": {
         "max_attempts": 3,
         "backoff_base": 2,
         "backoff_max_seconds": 60
       },
       "environment": {
         "python_venv": "/home/sven/Claude/venv",
         "env_file": "~/.env.local",
         "gcp_credentials_path": "~/.config/gcloud/application_default_credentials.json"
       }
     }
     ```

2. **Verify Claude Code skill directory structure**
   - Directory: ~/.claude/skills/
   - Contents should include:
     - image-gen.sh (shell wrapper, executable)
     - image-gen.py (Python implementation, executable)
   - If directory missing, create: mkdir -p ~/.claude/skills

3. **Register skill** (if Claude Code requires registration file)
   - Some skill systems use ~/.claude/skills/MANIFEST.md or similar registry
   - Check if file exists: ls -la ~/.claude/skills/MANIFEST* or ~/.claude/skills/index*
   - If registry exists, add entry for image-gen:
     ```markdown
     ## image-gen
     - **Command:** `/image-gen`
     - **Description:** Generate images using Vertex AI
     - **Usage:** `/image-gen "your image description"`
     - **Implemented:** Task 3, Phase 3
     ```
   - If no registry, create ~/.claude/skills/README.md with skill documentation

4. **Create persistent image storage directory**
   - Directory: ~/.claude/images/
   - Create with: mkdir -p ~/.claude/images/
   - Create .gitignore to prevent image commits: echo "*.png\n*.jpg\n*.jpeg" > ~/.claude/images/.gitignore

5. **Document configuration** in ~/.claude/config/image-gen-README.md
   - Explain each configuration parameter
   - List environment prerequisites
   - Provide troubleshooting guide

Environment variables loaded from ~/.env.local (created in Phase 1):
- GCP_PROJECT_ID → used in config as {project}
- GCP_REGION → used in config as {region}

These are substituted at runtime into endpoint_template.
  </action>
  <verify>
    <automated>
# Verify config file exists and is valid JSON
test -f ~/.claude/config/image-gen-config.json && \
python3 -c "import json; json.load(open(os.path.expanduser('~/.claude/config/image-gen-config.json')))" && \
echo "Config file valid JSON"

# Verify skill directory structure
test -d ~/.claude/skills && \
test -x ~/.claude/skills/image-gen.sh && \
test -x ~/.claude/skills/image-gen.py && \
echo "Skill directory structure correct"

# Verify image storage directory exists
test -d ~/.claude/images && echo "Image storage directory exists"

# Verify .gitignore in image directory
test -f ~/.claude/images/.gitignore && \
grep -q "*.png" ~/.claude/images/.gitignore && \
echo "Image directory .gitignore configured"

# Verify config contains required keys
python3 -c "
import json
with open(os.path.expanduser('~/.claude/config/image-gen-config.json')) as f:
    config = json.load(f)
    required_keys = ['skill', 'api', 'generation', 'storage', 'retry', 'environment']
    for key in required_keys:
        assert key in config, f'Missing key: {key}'
print('Config has all required keys')
"
    </automated>
  </verify>
  <done>
Configuration file created at ~/.claude/config/image-gen-config.json with all required parameters. Skill directories (~/.claude/skills/, ~/.claude/images/) created and properly structured. Image storage directory configured with .gitignore to prevent tracking generated images. If Claude Code uses manifest registry, skill entry added.
  </done>
</task>

<task type="checkpoint:human-verify">
  <what-built>
Three executable skill components:
1. Shell wrapper (~/.claude/skills/image-gen.sh) — entry point, venv activation, error handling
2. Python implementation (~/.claude/skills/image-gen.py) — REST API calls, image generation, retry logic
3. Configuration (~/.claude/config/image-gen-config.json) — centralized settings and documentation
4. Storage directory (~/.claude/images/) — persistent image location with .gitignore
  </what-built>
  <how-to-verify>
Test the skill in Claude Code directly:

1. **Test successful image generation with valid prompt:**
   ```
   /image-gen "a serene landscape with mountains, clear blue sky, and a calm lake"
   ```
   Expected: Skill returns SUCCESS, displays inline image, saves file to ~/.claude/images/

2. **Verify image file created:**
   ```
   ls -lh ~/.claude/images/ | head -5
   ```
   Expected: Latest PNG file with timestamp in name (e.g., 20260401_211500_a1b2c3d4.png)

3. **Test error handling — empty prompt:**
   ```
   /image-gen ""
   ```
   Expected: Error message "Prompt cannot be empty"

4. **Test error handling — very long prompt:**
   ```
   /image-gen "$(python3 -c 'print(\"a\" * 2000)')"
   ```
   Expected: Error message about prompt length exceeding limit

5. **Verify inline image display:**
   - Check that image rendered inline in Claude Code output (markdown ![](path) syntax)
   - Verify image is viewable and looks reasonable for the prompt

6. **Check authentication:**
   - Run skill and verify no "Authentication failed" errors
   - Confirm Bearer token refreshed successfully

7. **Monitor for quota errors:**
   - If you see "API quota exceeded", quota system working correctly
   - Note: Typical Vertex AI quota is 1000 images/month; phase testing should use ~5-10
  </how-to-verify>
  <resume-signal>
Type "verified" if all tests pass and skill works correctly. Describe any issues encountered, or type "approved" to proceed to success criteria check.
  </resume-signal>
</task>

</tasks>

<verification>
After all tasks complete, verify:

1. **Skill invocability:**
   - `/image-gen "test prompt"` executes without syntax errors
   - Command recognized by Claude Code
   - Output appears inline in chat

2. **Image generation:**
   - Valid prompt generates 1024x1024 PNG image
   - Image file saves to ~/.claude/images/ with correct naming
   - Image visible when displayed in Claude Code markdown

3. **Error handling — tested scenarios:**
   - Empty prompt → clear error message
   - Invalid/malformed prompt → rejected with feedback
   - API quota exceeded → "try again later" message
   - Network timeout → automatic retry (up to 3 attempts)
   - Missing authentication → "check GCP credentials" message
   - Missing .env.local → clear setup instructions

4. **Performance:**
   - Skill responds within 120 seconds (API timeout)
   - No memory leaks or hanging processes

5. **Integration:**
   - Skills directory structure correct (~/.claude/skills/)
   - All scripts executable and importable
   - Configuration loads without errors
   - Image storage directory writable

6. **Documentation:**
   - Configuration file fully documented
   - Help text available (`/image-gen --help`)
   - Error messages actionable and specific
</verification>

<success_criteria>
Phase 3 complete when:

✅ **Skill Executable**
- `/image-gen "a serene landscape"` produces displayable PNG image
- Image saved to ~/.claude/images/{timestamp}_{hash}.png
- Image displays inline in Claude Code output

✅ **API Integration Working**
- Vertex AI REST API called successfully
- Bearer token acquired via Application Default Credentials
- Image data decoded from base64 response

✅ **Error Handling Robust**
- Empty prompt rejected: exit code 2, clear message
- Quota errors (429) handled: "API quota exceeded" message
- Timeouts handled: automatic retry (3 attempts, 120s each)
- Auth failures handled: "check GCP credentials" message
- Invalid API responses handled: "unexpected response format" message

✅ **Storage Persistent**
- Images persist in ~/.claude/images/ after skill execution
- Naming scheme consistent: {timestamp}_{prompt_hash}.png
- Directory .gitignore prevents accidental commits

✅ **Configuration Complete**
- ~/.claude/config/image-gen-config.json documents all settings
- ~/.env.local provides GCP_PROJECT_ID and GCP_REGION
- Python venv (Phase 2) properly integrated

✅ **Requirements Met**
- F3.1: `/image-gen` skill with prompt parameter ✓
- F3.2: Image generation via Vertex AI API ✓
- F3.3: Images saved to persistent directory ✓
- F3.4: Image displays inline in Claude Code ✓
- F3.5: Error handling for quota, timeout, invalid prompts ✓
</success_criteria>

<output>
After Phase 3 completion, generate summary report: `.planning/phases/03-skill-implementation/03-SUMMARY.md`

Report should include:
- All 4 tasks completed with execution timestamps
- Test results from human verification checkpoint
- Example successful image generation (filename, prompt, timestamp)
- Error handling test results (empty prompt, quota, timeout)
- Integration verification (directories, permissions, imports)
- Skills registered in Claude Code
- Cost analysis (number of API calls × $0.01/image)
- Dependencies satisfied from Phase 1-2
- Next steps for Phase 4 (polish, documentation, edge cases)
- Confirmation that `/image-gen` ready for production use
</output>
