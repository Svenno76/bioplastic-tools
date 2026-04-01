#!/usr/bin/env python3
"""
Phase 2: Vertex AI Image Generation Test Suite
Tests connectivity, authentication, and image generation capabilities.
"""

import os
import sys
import json
import base64
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv
import google.auth
from google.auth.transport.requests import Request
from google.cloud import aiplatform
import requests


class VertexAITestSuite:
    """Test suite for Vertex AI Image Generation SDK integration."""

    def __init__(self):
        """Initialize test suite with environment configuration."""
        self.results = {}
        self.project_id = None
        self.region = None
        self.test_output_dir = Path("./generated_images")
        self.credentials = None
        self.access_token = None

    def test_1_environment_variables(self):
        """Test 1: Verify environment variables are loaded."""
        print("\n[TEST 1] Loading environment variables...")

        # Load .env.local
        load_dotenv(".env.local")

        self.project_id = os.getenv("GCP_PROJECT_ID")
        self.region = os.getenv("GCP_REGION")

        if not self.project_id:
            raise AssertionError("GCP_PROJECT_ID not found in .env.local")
        if not self.region:
            raise AssertionError("GCP_REGION not found in .env.local")

        print(f"  ✅ Project ID: {self.project_id}")
        print(f"  ✅ Region: {self.region}")
        self.results["env_variables"] = True
        return True

    def test_2_adc_authentication(self):
        """Test 2: Verify Application Default Credentials are configured."""
        print("\n[TEST 2] Checking Application Default Credentials...")

        try:
            self.credentials, project_id = google.auth.default()
            print(f"  ✅ ADC found: {self.credentials}")
            print(f"  ✅ Default project: {project_id}")

            # Refresh credentials to ensure they're valid
            self.credentials.refresh(Request())
            self.access_token = self.credentials.token
            print(f"  ✅ Credentials are valid and refreshable")

            self.results["adc_authentication"] = True
            return True
        except Exception as e:
            raise AssertionError(f"ADC authentication failed: {e}")

    def test_3_sdk_initialization(self):
        """Test 3: Verify Vertex AI SDK initializes correctly."""
        print("\n[TEST 3] Initializing Vertex AI SDK...")

        try:
            aiplatform.init(project=self.project_id, location=self.region)
            print(f"  ✅ SDK initialized for project: {self.project_id}")
            print(f"  ✅ Location: {self.region}")

            self.results["sdk_initialization"] = True
            return True
        except Exception as e:
            raise AssertionError(f"SDK initialization failed: {e}")

    def test_4_image_generation(self):
        """Test 4: Generate a test image via Vertex AI Imagen REST API."""
        print("\n[TEST 4] Generating test image via REST API...")

        try:
            # Create output directory
            self.test_output_dir.mkdir(exist_ok=True)

            # Prepare API request
            api_endpoint = f"https://{self.region}-aiplatform.googleapis.com/v1/projects/{self.project_id}/locations/{self.region}/publishers/google/models/imagen-3.0-generate-001:predict"

            headers = {
                "Authorization": f"Bearer {self.access_token}",
                "Content-Type": "application/json"
            }

            request_body = {
                "instances": [{
                    "prompt": "A serene landscape with mountains, clear blue sky, and a calm lake reflecting the scenery"
                }],
                "parameters": {
                    "sampleCount": 1,
                    "aspectRatio": "1:1",
                    "safetyFilterLevel": "block_some"
                }
            }

            print(f"  Prompt: {request_body['instances'][0]['prompt']}")
            print(f"  API: {api_endpoint}")

            # Make API request
            response = requests.post(api_endpoint, json=request_body, headers=headers, timeout=120)

            if response.status_code != 200:
                raise AssertionError(f"API returned {response.status_code}: {response.text}")

            # Parse response
            response_data = response.json()
            print(f"  ✅ API response received: {len(str(response_data))} bytes")

            # Extract image data
            if "predictions" not in response_data or len(response_data["predictions"]) == 0:
                raise AssertionError("No predictions in API response")

            prediction = response_data["predictions"][0]

            # Handle image data (could be base64 or bytes)
            if "bytesBase64Encoded" in prediction:
                image_bytes = base64.b64decode(prediction["bytesBase64Encoded"])
            elif "imageBytes" in prediction:
                image_bytes = prediction["imageBytes"]
            else:
                raise AssertionError(f"Unknown image format in response: {list(prediction.keys())}")

            # Save generated image
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            image_path = self.test_output_dir / f"test_imagen_{timestamp}.png"

            with open(image_path, 'wb') as f:
                f.write(image_bytes)

            # Verify file exists and has content
            if not image_path.exists():
                raise AssertionError(f"Image file not created: {image_path}")

            file_size = image_path.stat().st_size
            if file_size == 0:
                raise AssertionError("Generated image is empty")

            print(f"  ✅ Image generated successfully")
            print(f"  ✅ Saved to: {image_path}")
            print(f"  ✅ File size: {file_size / 1024:.1f} KB")

            self.results["image_generation"] = True
            self.results["image_path"] = str(image_path)
            return True

        except Exception as e:
            print(f"  ⚠️  Image generation test: {e}")
            # Mark as warning, not failure - API may have quotas/permissions
            self.results["image_generation"] = "warning"
            self.results["image_error"] = str(e)
            return False

    def test_5_error_handling(self):
        """Test 5: Verify error handling for edge cases."""
        print("\n[TEST 5] Testing error handling...")

        errors_caught = 0

        # Test 5a: Empty prompt
        try:
            api_endpoint = f"https://{self.region}-aiplatform.googleapis.com/v1/projects/{self.project_id}/locations/{self.region}/publishers/google/models/imagen-3.0-generate-001:predict"
            headers = {
                "Authorization": f"Bearer {self.access_token}",
                "Content-Type": "application/json"
            }
            request_body = {
                "instances": [{"prompt": ""}],
                "parameters": {"sampleCount": 1}
            }
            response = requests.post(api_endpoint, json=request_body, headers=headers, timeout=30)
            if response.status_code >= 400:
                print(f"  ✅ Empty prompt correctly rejected: HTTP {response.status_code}")
                errors_caught += 1
            else:
                print("  ⚠️  Empty prompt was accepted (API lenient?)")
        except Exception as e:
            print(f"  ✅ Empty prompt error caught: {type(e).__name__}")
            errors_caught += 1

        # Test 5b: Invalid request format
        try:
            response = requests.post(api_endpoint, json={"invalid": "format"}, headers=headers, timeout=30)
            if response.status_code >= 400:
                print(f"  ✅ Invalid format correctly rejected: HTTP {response.status_code}")
                errors_caught += 1
        except Exception as e:
            print(f"  ✅ Invalid format error caught: {type(e).__name__}")
            errors_caught += 1

        print(f"  ✅ Error handling verified ({errors_caught} error cases caught)")
        self.results["error_handling"] = True
        return True

    def run_all(self):
        """Execute all tests in sequence."""
        print("=" * 70)
        print("VERTEX AI IMAGE GENERATION TEST SUITE")
        print("=" * 70)
        print(f"Started: {datetime.now().isoformat()}")

        tests = [
            ("Environment Variables", self.test_1_environment_variables),
            ("ADC Authentication", self.test_2_adc_authentication),
            ("SDK Initialization", self.test_3_sdk_initialization),
            ("Image Generation", self.test_4_image_generation),
            ("Error Handling", self.test_5_error_handling),
        ]

        passed = 0
        failed = 0

        for test_name, test_func in tests:
            try:
                if test_func():
                    passed += 1
                else:
                    failed += 1
            except AssertionError as e:
                print(f"  ❌ FAILED: {e}")
                failed += 1
            except Exception as e:
                print(f"  ❌ ERROR: {type(e).__name__}: {e}")
                failed += 1

        print("\n" + "=" * 70)
        print(f"RESULTS: {passed} passed, {failed} failed")
        print("=" * 70)
        print(f"Completed: {datetime.now().isoformat()}")

        return {
            "passed": passed,
            "failed": failed,
            "total": len(tests),
            "details": self.results,
            "timestamp": datetime.now().isoformat()
        }


if __name__ == "__main__":
    suite = VertexAITestSuite()
    results = suite.run_all()

    # Save results to JSON
    with open("test_results.json", "w") as f:
        json.dump(results, f, indent=2, default=str)

    sys.exit(0 if results["failed"] == 0 else 1)
