#!/bin/bash
# Remove temporary passwordless sudo

echo "Removing temporary passwordless sudo..."
sudo rm /etc/sudoers.d/temp-nopasswd-sven

if [ $? -eq 0 ]; then
  echo "✓ Passwordless sudo removed"
  echo "  Normal sudo password prompts are restored"
else
  echo "✗ Failed to remove passwordless sudo"
  exit 1
fi
