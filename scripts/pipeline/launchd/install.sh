#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
root="$(cd ../../.. && pwd -P)"
node="$(node -p process.execPath)"
target="$HOME/Library/LaunchAgents"
domain="gui/$(id -u)"
mkdir -p "$target"
for file in local.studyhub.*.plist; do
  label="${file%.plist}"
  dest="$target/$file"
  plutil -lint "$file"
  cp "$file" "$dest"
  plutil -replace ProgramArguments.0 -string "$node" "$dest"
  plutil -replace WorkingDirectory -string "$root" "$dest"
  plutil -replace EnvironmentVariables.PATH -string "$(dirname "$node"):$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" "$dest"
  plutil -lint "$dest"
  launchctl bootout "$domain/$label" 2>/dev/null || true
  launchctl bootstrap "$domain" "$dest"
done
