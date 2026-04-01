#!/bin/bash
# Setup passwordless sudo for apt commands

echo "Setting up passwordless sudo for apt..."
sudo mkdir -p /etc/sudoers.d
echo "$USER ALL=(ALL) NOPASSWD: /usr/bin/apt, /usr/bin/apt-get" | sudo tee /etc/sudoers.d/apt
sudo chmod 440 /etc/sudoers.d/apt
echo "Done! You can now run apt commands without a password prompt."
