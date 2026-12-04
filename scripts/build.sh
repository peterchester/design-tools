#!/bin/bash
# Builds a double-click installer zip for one extension.
#   scripts/build.sh brand-guide-builder   ->  dist/brand-guide-builder-<version>.zip
# Name and version come from the extension's panel/CSXS/manifest.xml.
set -euo pipefail

EXT="${1:?Usage: scripts/build.sh <extension-folder-name>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/extensions/$EXT"
MANIFEST="$DIR/panel/CSXS/manifest.xml"
[ -f "$MANIFEST" ] || { echo "No manifest at $MANIFEST" >&2; exit 1; }

NAME="$(sed -n 's/.*ExtensionBundleName="\([^"]*\)".*/\1/p' "$MANIFEST" | head -1)"
VERSION="$(sed -n 's/.*ExtensionBundleVersion="\([^"]*\)".*/\1/p' "$MANIFEST" | head -1)"
FOLDER="$(printf '%s' "$NAME" | tr -d ' ')"      # CEP folder name, e.g. BrandGuideBuilder
PKG="$NAME Installer"
OUT="$ROOT/dist/$EXT-$VERSION.zip"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/$PKG" "$ROOT/dist"

cp -R "$DIR/panel" "$WORK/$PKG/$FOLDER"
find "$WORK" \( -name .DS_Store -o -name .debug \) -delete

fill() { sed -e "s/__NAME__/$NAME/g" -e "s/__FOLDER__/$FOLDER/g" -e "s/__VERSION__/$VERSION/g" "$1" > "$2"; }
fill "$ROOT/shared/installer/Install.command"   "$WORK/$PKG/Install $NAME.command"
fill "$ROOT/shared/installer/Uninstall.command" "$WORK/$PKG/Uninstall $NAME.command"
fill "$ROOT/shared/installer/READ ME FIRST.txt" "$WORK/$PKG/READ ME FIRST.txt"
chmod +x "$WORK/$PKG/"*.command

# Zip in the temp folder, then copy: some synced folders block zip's temp files
(cd "$WORK" && zip -qr -X installer.zip "$PKG")
cp "$WORK/installer.zip" "$OUT"
echo "Built $OUT"
