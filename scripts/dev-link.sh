#!/bin/bash
# Development setup (Mac): lets Illustrator load an extension straight from
# this repo, so edits show up after closing and reopening the panel.
#   scripts/dev-link.sh brand-guide-builder
set -euo pipefail

EXT="${1:?Usage: scripts/dev-link.sh <extension-folder-name>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PANEL="$ROOT/extensions/$EXT/panel"
MANIFEST="$PANEL/CSXS/manifest.xml"
[ -f "$MANIFEST" ] || { echo "No manifest at $MANIFEST" >&2; exit 1; }

NAME="$(sed -n 's/.*ExtensionBundleName="\([^"]*\)".*/\1/p' "$MANIFEST" | head -1)"
FOLDER="$(printf '%s' "$NAME" | tr -d ' ')"
EXT_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST="$EXT_DIR/$FOLDER"

# Allow unsigned extensions
for v in 9 10 11 12 13; do defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1; done

mkdir -p "$EXT_DIR"
if [ -L "$DEST" ]; then
  rm "$DEST"                                   # old link (e.g. a previous folder)
elif [ -e "$DEST" ]; then
  BACKUP="$DEST.backup-$(date +%Y%m%d-%H%M%S)"
  mv "$DEST" "$BACKUP"                         # installed copy: keep it, out of the way
  echo "Moved the installed copy to: $BACKUP"
fi
ln -s "$PANEL" "$DEST"

echo "Linked $DEST -> $PANEL"
echo "Restart Illustrator, then open Window > Extensions > $NAME."
