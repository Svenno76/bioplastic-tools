#!/bin/bash
# Temporary passwordless sudo setup for SSL certificate fixes
# IMPORTANT: Remove with: sudo rm /etc/sudoers.d/temp-nopasswd-sven
# Or run: /home/sven/cleanup-sudo.sh

echo "Setting up temporary passwordless sudo for sven..."
echo "sven ALL=(ALL) NOPASSWD: ALL" | sudo tee /etc/sudoers.d/temp-nopasswd-sven > /dev/null

# Verify it worked
if sudo -n true 2>/dev/null; then
  echo "✓ Passwordless sudo enabled!"
  echo ""
  echo "⚠️  REMEMBER: This is TEMPORARY and INSECURE"
  echo "Remove it when done by running:"
  echo "  sudo rm /etc/sudoers.d/temp-nopasswd-sven"
else
  echo "✗ Failed to enable passwordless sudo"
  exit 1
fi
