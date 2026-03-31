---
phase: 01-google-cloud-setup
plan: 01
type: execute
wave: 1
depends_on: []
files_modified: [".env.local", ".planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md"]
autonomous: false
requirements: [F1.1, F1.2, F1.3, F1.4, F1.5, R1, R2]
user_setup:
  - service: "Google Cloud Console"
    why: "Project creation, API enablement, IAM configuration"
    dashboard_config:
      - task: "Create new GCP project or identify existing project"
        location: "Google Cloud Console → Projects (top left) → New Project"
      - task: "Verify billing account is active"
        location: "Google Cloud Console → Billing → Account Setup"
      - task: "Enable Vertex AI API"
        location: "Google Cloud Console → APIs & Services → Library → search 'Vertex AI' → Enable"
      - task: "Grant Vertex AI User IAM role"
        location: "Google Cloud Console → IAM & Admin → Permissions → Grant Access"

must_haves:
  truths:
    - "User can authenticate via gcloud CLI with personal account"
    - "gcloud CLI reports correct GCP project as default"
    - "Vertex AI API is enabled in GCP project"
    - "User has Vertex AI User IAM role in project"
    - "Default region is set and accessible for Vertex AI"
    - "gcloud auth application-default login has been run for Python SDK use"
  artifacts:
    - path: ".env.local"
      provides: "GCP_PROJECT_ID and GCP_REGION for downstream phases"
      contains: "GCP_PROJECT_ID=, GCP_REGION="
    - path: ".planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md"
      provides: "Documented project setup details for Phase 2/3 reference"
      contains: "Project ID, Region, Billing status, API status"
  key_links:
    - from: "GCP Console (billing enabled)"
      to: "API enablement"
      via: "Billing prerequisite"
      pattern: "Billing account active before gcloud services enable"
    - from: "gcloud CLI authentication"
      to: "Python SDK initialization"
      via: "Application Default Credentials"
      pattern: "gcloud auth application-default login → ~/.config/gcloud/application_default_credentials.json"
    - from: "Default region set"
      to: "Vertex AI API calls"
      via: "gcloud config compute/region"
      pattern: "All downstream gcloud and Python calls require region"
---

<objective>
Google Cloud project ready with Vertex AI API enabled, gcloud CLI authenticated, and credentials configured for Phase 2 SDK testing.

Purpose: Establish authenticated access to Google Cloud resources; create foundation for Python SDK installation and testing.

Output:
- Working gcloud CLI authenticated to user's GCP account
- Vertex AI API enabled in project
- Project ID and region documented in .env.local
- Application Default Credentials configured for Python SDK
- User ready for Phase 2 SDK setup and connectivity testing
</objective>

<execution_context>
This plan assumes:
- User has a valid Google Cloud account (with billing enabled or available)
- User's machine has internet connectivity to Google Cloud APIs
- User has admin access to their GCP project (can create projects, enable APIs, grant IAM roles)
- User is running this phase on their local machine (not in a VM or container)

Critical research findings (from 01-RESEARCH.md):
- Billing MUST be active or APIs fail silently (appears enabled but non-functional)
- IAM: Explicitly grant "Vertex AI User" role (common gotcha, permission errors will occur without it)
- Region MUST be set early; many gcloud commands fail cryptically without it
- Imagen models deprecated June 30, 2026 — Phase 3/4 must plan migration to Gemini image models
- User credentials (gcloud auth login) appropriate for development; sufficient for Phases 1-3
</execution_context>

<context>
@.planning/ROADMAP.md
@.planning/REQUIREMENTS.md
@.planning/PROJECT.md
@.planning/phases/01-google-cloud-setup/01-CONTEXT.md
@.planning/phases/01-google-cloud-setup/01-RESEARCH.md
</context>

<tasks>

<task type="checkpoint:human-action">
  <name>Task 1: Create/Verify Google Cloud Project and Enable Billing</name>
  <files>.planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md</files>
  <what-to-do>
    Create a new GCP project or identify an existing project you want to use. Verify that billing is enabled (critical prerequisite for API functionality).
  </what-to-do>
  <steps>
    1. Go to Google Cloud Console: https://console.cloud.google.com/
    2. Click the project dropdown (top left, shows "Select a Project")
    3. Click "New Project"
    4. Enter project name (e.g., "Vertex AI Image Gen") and keep project ID (or customize if preferred)
    5. Note the Project ID — you will need it for later tasks
    6. Click "Create"
    7. Wait for project to be created (takes ~1 minute)
    8. Once created, select the project from the dropdown
    9. Go to Billing (top navigation or search "Billing")
    10. If no billing account is attached, click "Link Billing Account" and select or create one
    11. Verify that billing shows "Active" or "Enabled"
  </steps>
  <expected-outcome>
    GCP project created and selected. Billing account active. Project ID visible in GCP Console title bar or Project Settings.
  </expected-outcome>
  <resume-signal>
    After completing the steps above, provide the Project ID (e.g., "my-vertex-ai-project-123"). Type "ready" to continue.
  </resume-signal>
</task>

<task type="checkpoint:human-action">
  <name>Task 2: Enable Vertex AI API and Set Default Region</name>
  <files></files>
  <what-to-do>
    Enable the Vertex AI API in your GCP project and set a default region for API calls. This is required before gcloud CLI commands can access Vertex AI resources.
  </what-to-do>
  <steps>
    1. In Google Cloud Console, go to "APIs & Services" (search bar or left menu)
    2. Click "Library"
    3. Search for "Vertex AI" in the search box
    4. Click the "Vertex AI API" result
    5. Click "Enable" button (may take 1-2 minutes)
    6. Once enabled, you'll see "Disable" button (indicating it's active)
    7. Go to "APIs & Services" → "Enabled APIs & services"
    8. Verify "Vertex AI API" appears in the list
    9. Go to "IAM & Admin" → "Quotas & System Quotas"
    10. Verify you can see quotas for aiplatform API (confirming API is enabled)
  </steps>
  <expected-outcome>
    Vertex AI API shows as "Enabled" in GCP Console. No error messages when viewing API details.
  </expected-outcome>
  <resume-signal>
    Confirm you can see the Vertex AI API in the "Enabled APIs & services" list. Type "api-enabled" to continue.
  </resume-signal>
</task>

<task type="checkpoint:human-action">
  <name>Task 3: Grant Vertex AI User IAM Role to Your Account</name>
  <files></files>
  <what-to-do>
    Grant the "Vertex AI User" IAM role to your account. This is a critical step — without this role, API calls will fail with permission errors even if the API is enabled.
  </what-to-do>
  <steps>
    1. In Google Cloud Console, go to "IAM & Admin" (left menu or search)
    2. Click "Grants" (or "IAM" tab)
    3. Click "Grant Access" button (top right)
    4. In "New principals" field, enter your email address (the one you're using to log into Google Cloud)
    5. In "Select a role" dropdown, search for and select "Vertex AI User" (or "roles/aiplatform.user")
    6. Click "Save"
    7. You should see a confirmation message and your email appearing in the members list with "Vertex AI User" role
  </steps>
  <expected-outcome>
    Your email address appears in the IAM Members list with "Vertex AI User" role assigned. No error messages.
  </expected-outcome>
  <resume-signal>
    Confirm your email is visible in the IAM Members list with "Vertex AI User" role. Type "iam-granted" to continue.
  </resume-signal>
</task>

<task type="auto">
  <name>Task 4: Install gcloud CLI (Platform-Specific)</name>
  <files></files>
  <action>
    Install the Google Cloud SDK (gcloud CLI) using the platform-native package manager.

    For Linux (Debian/Ubuntu):
    ```bash
    curl https://packages.cloud.google.com/apt/doc/apt-key.gpg | sudo apt-key add -
    echo "deb https://packages.cloud.google.com/apt cloud-sdk main" | sudo tee -a /etc/apt/sources.list.d/google-cloud-sdk.list
    sudo apt-get update
    sudo apt-get install google-cloud-cli
    ```

    For macOS:
    ```bash
    curl https://sdk.cloud.google.com | bash
    exec -l $SHELL  # Reload shell
    ```

    For Windows (PowerShell as Administrator):
    ```powershell
    (New-Object Net.WebClient).DownloadFile("https://dl.google.com/dl/cloudsdk/channels/rapid/GoogleCloudSDKInstaller.exe", "$env:Temp\GoogleCloudSDKInstaller.exe"); & $env:Temp\GoogleCloudSDKInstaller.exe
    ```

    After installation completes, verify:
    ```bash
    gcloud --version
    ```

    Should output gcloud version and component versions.
  </action>
  <verify>
    <automated>gcloud --version | grep "Google Cloud SDK"</automated>
  </verify>
  <done>gcloud CLI installed and accessible from terminal. `gcloud --version` returns version information.</done>
</task>

<task type="checkpoint:human-action">
  <name>Task 5: Authenticate gcloud CLI with Google Account</name>
  <files></files>
  <what-to-do>
    Run `gcloud auth login` to authenticate the gcloud CLI with your Google Cloud account. This opens a browser for OAuth authentication.
  </what-to-do>
  <steps>
    1. Open a terminal
    2. Run: `gcloud auth login`
    3. A browser window will open with Google login
    4. Log in with the same Google account you used for GCP Console
    5. When prompted to give gcloud permission to access your account, click "Allow"
    6. Browser will show confirmation; return to terminal
    7. Verify the account listed in terminal matches your email
  </steps>
  <expected-outcome>
    Terminal shows "You are now authenticated with the Google Cloud SDK" or similar. `gcloud auth list` shows your account as ACTIVE.
  </expected-outcome>
  <resume-signal>
    After successful authentication, type "auth-complete" to continue. (Do NOT run gcloud commands yet.)
  </resume-signal>
</task>

<task type="auto">
  <name>Task 6: Configure gcloud Default Project and Region</name>
  <files>.env.local, .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md</files>
  <action>
    Set the default project and region in gcloud configuration. Replace PROJECT_ID with the project ID you noted in Task 1 (e.g., "my-vertex-ai-project-123").

    Choose a region closest to you or your intended users. Recommended regions for Vertex AI:
    - us-central1 (Iowa) — default, widely available
    - us-east4 (Virginia)
    - europe-west1 (Belgium) — good for EU
    - asia-northeast1 (Tokyo) — good for Asia-Pacific

    Run the following:
    ```bash
    PROJECT_ID="your-project-id"  # Replace with your actual project ID
    gcloud config set project $PROJECT_ID
    gcloud config set compute/region us-central1  # Or your preferred region
    ```

    Verify the configuration:
    ```bash
    gcloud config get-value project
    gcloud config get-value compute/region
    ```

    Both should return values (no errors). Create or update .env.local file:
    ```bash
    cat > .env.local <<'EOF'
    # Google Cloud Configuration
    GCP_PROJECT_ID=your-project-id
    GCP_REGION=us-central1
    EOF
    ```

    Also create documentation file for Phase 2/3 reference:
    ```bash
    cat > .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md <<'EOF'
    # Phase 1: Project Configuration Summary

    **Project ID:** your-project-id
    **Region:** us-central1
    **Billing:** Enabled (verified in GCP Console)
    **Vertex AI API:** Enabled
    **IAM Role:** Vertex AI User (granted to user account)
    **Authentication Method:** User credentials (gcloud auth login)
    **Date Created:** 2026-03-31

    ## Setup Summary
    - GCP project created and selected
    - Billing account active
    - Vertex AI API enabled
    - User granted Vertex AI User IAM role
    - gcloud CLI installed and authenticated
    - Default project and region configured

    ## Next Steps (Phase 2)
    - Install google-cloud-aiplatform Python SDK
    - Run connectivity test script
    - Generate test image via Vertex AI API
    EOF
    ```
  </action>
  <verify>
    <automated>gcloud config get-value project && gcloud config get-value compute/region && test -f .env.local && grep -q "GCP_PROJECT_ID" .env.local</automated>
  </verify>
  <done>gcloud config shows correct project and region. .env.local file created with GCP_PROJECT_ID and GCP_REGION. .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md created with setup summary.</done>
</task>

<task type="auto">
  <name>Task 7: Set up Application Default Credentials for Python SDK</name>
  <files></files>
  <action>
    Run `gcloud auth application-default login` to set up Application Default Credentials (ADC). This allows Python SDK scripts to authenticate automatically without hardcoding credentials.

    ```bash
    gcloud auth application-default login
    ```

    This will:
    - Open a browser for OAuth authentication (same process as Task 5)
    - Store credentials at ~/.config/gcloud/application_default_credentials.json
    - Allow Python code to access these credentials automatically

    Verify ADC is working:
    ```bash
    gcloud auth application-default print-access-token
    ```

    This should return a long token string (truncated in output). If successful, you'll see a valid JWT-like token. If you see an error, it means ADC is not set up correctly.
  </action>
  <verify>
    <automated>gcloud auth application-default print-access-token > /dev/null 2>&1 && echo "✓ ADC configured"</automated>
  </verify>
  <done>Application Default Credentials configured. `gcloud auth application-default print-access-token` returns a valid access token. Python SDK will be able to authenticate in Phase 2.</done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 8: Verify Complete Setup</name>
  <what-built>
    Complete Google Cloud project setup with authentication and API enablement.
  </what-built>
  <how-to-verify>
    Run the following verification commands in your terminal and confirm all outputs are as expected:

    ```bash
    echo "=== 1. Verify gcloud CLI ==="
    gcloud --version
    # Expected: Google Cloud SDK version number

    echo "=== 2. Verify authenticated account ==="
    gcloud auth list
    # Expected: Your email with ACTIVE status

    echo "=== 3. Verify default project ==="
    gcloud config get-value project
    # Expected: Your project ID (e.g., "my-vertex-ai-project-123")

    echo "=== 4. Verify default region ==="
    gcloud config get-value compute/region
    # Expected: Your region (e.g., "us-central1")

    echo "=== 5. Verify Vertex AI API is enabled ==="
    gcloud services list --enabled --filter="name:aiplatform"
    # Expected: aiplatform.googleapis.com appears in output

    echo "=== 6. Verify Application Default Credentials ==="
    gcloud auth application-default print-access-token > /dev/null 2>&1 && echo "✓ ADC is configured" || echo "✗ ADC not configured"
    # Expected: ✓ ADC is configured

    echo "=== 7. Check .env.local ==="
    cat .env.local
    # Expected: GCP_PROJECT_ID and GCP_REGION are set
    ```

    All checks should pass with no error messages.
  </how-to-verify>
  <expected-status>
    - gcloud --version shows SDK version
    - gcloud auth list shows your email with ACTIVE
    - gcloud config get-value project returns your project ID
    - gcloud config get-value compute/region returns your region
    - gcloud services list shows aiplatform.googleapis.com
    - ADC token command succeeds
    - .env.local contains correct values
  </expected-status>
  <resume-signal>
    After running all verification commands, confirm that all checks passed. Type "verified-complete" or describe any issues you encountered.
  </resume-signal>
</task>

</tasks>

<verification>
Phase 1 complete when:
1. GCP project created with billing enabled
2. Vertex AI API enabled in GCP Console
3. Vertex AI User IAM role granted to authenticated account
4. gcloud CLI installed and authenticated (`gcloud auth list` shows ACTIVE account)
5. Default project and region configured (`gcloud config get-value` returns correct values)
6. Application Default Credentials configured (`gcloud auth application-default print-access-token` succeeds)
7. .env.local created with GCP_PROJECT_ID and GCP_REGION
8. .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md created with setup summary
9. All verification commands from Task 8 pass without errors

Blocking issues that prevent Phase 1 completion:
- Billing account not enabled → APIs will fail silently in Phase 2
- IAM role not granted → Python SDK calls will get permission errors
- Region not set → gcloud commands will fail cryptically
- ADC not configured → Python SDK in Phase 2 will not be able to authenticate
</verification>

<success_criteria>
Phase 1 is complete when:

1. **User Authentication:**
   - `gcloud auth list` shows authenticated user account
   - `gcloud auth application-default print-access-token` returns valid token

2. **Project Configuration:**
   - `gcloud config get-value project` returns correct project ID
   - `gcloud config get-value compute/region` returns chosen region
   - .env.local file exists with GCP_PROJECT_ID and GCP_REGION exported

3. **API Enablement:**
   - `gcloud services list --enabled | grep aiplatform` returns aiplatform.googleapis.com
   - Google Cloud Console "APIs & Services" shows Vertex AI API as "Enabled"

4. **Documentation:**
   - .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md created and contains project details
   - Credentials configured for Python SDK use (Application Default Credentials)

5. **Readiness for Phase 2:**
   - User can proceed to Phase 2 (SDK Setup & Testing) with all prerequisites met
   - No authentication or API enablement issues

**Exit Criteria (before moving to Phase 2):**
- All 8 tasks complete
- All verification checks from Task 8 pass
- User can confirm "Phase 1 complete" status
</success_criteria>

<output>
After completion, create `.planning/phases/01-google-cloud-setup/01-SUMMARY.md` documenting:
- Date completed
- Project ID used
- Region selected
- Any issues encountered and resolutions
- Confirmation that Phase 2 prerequisites are met

Commit files:
- .env.local (with GCP_PROJECT_ID and GCP_REGION)
- .planning/phases/01-google-cloud-setup/PROJECT_CONFIG.md
- .planning/phases/01-google-cloud-setup/01-SUMMARY.md
</output>
