#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for file in local.studyhub.*.plist; do
  launchctl bootout "gui/$(id -u)/${file%.plist}" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$file"
done
