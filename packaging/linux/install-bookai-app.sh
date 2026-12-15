#!/usr/bin/env bash
set -euo pipefail

APP_URL="${1:-http://127.0.0.1:3000}"
BROWSER_BIN=""

for candidate in google-chrome chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$candidate" >/dev/null 2>&1; then
    BROWSER_BIN="$candidate"
    break
  fi
done

if [ -z "$BROWSER_BIN" ]; then
  echo "[!] No Chromium-based browser found. Install Chromium or Chrome, or open $APP_URL in your browser and use 'Install App'."
  exit 1
fi

mkdir -p "$HOME/.local/share/applications"
cat > "$HOME/.local/share/applications/bookai.desktop" <<EOF
[Desktop Entry]
Name=BookAI
Comment=AI Book Platform & 3D Book Reader
Exec=$BROWSER_BIN --app=$APP_URL
Icon=accessories-dictionary
Terminal=false
Type=Application
Categories=Education;Office;Utility;
EOF

echo "[+] Installed BookAI desktop launcher at $HOME/.local/share/applications/bookai.desktop"
