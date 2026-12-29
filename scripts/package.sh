#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

VERSION="$(node -e '
  const fs = require("fs");
  const manifest = JSON.parse(fs.readFileSync("manifest.json", "utf8"));
  if (!manifest.version || !/^\d+(\.\d+){0,3}$/.test(manifest.version)) {
    console.error("Invalid or missing version in manifest.json:", manifest.version);
    process.exit(1);
  }
  process.stdout.write(manifest.version);
')"

OUT_DIR="${1:-$ROOT_DIR/dist}"
mkdir -p "$OUT_DIR"

ARCHIVE_NAME="bookmarks-menu-v${VERSION}.zip"
ARCHIVE_PATH="${OUT_DIR%/}/${ARCHIVE_NAME}"

rm -f "$ARCHIVE_PATH"

zip -r -X "$ARCHIVE_PATH" \
  manifest.json \
  popup.html \
  icons \
  src \
  styles \
  -x "*.DS_Store" "__MACOSX/*" "*/._*" "._*" >/dev/null

echo "Created $ARCHIVE_PATH"
