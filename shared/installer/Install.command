#!/bin/bash
# Installs the __NAME__ panel for Adobe Illustrator.
# Double-click to run. If macOS blocks it: System Settings > Privacy & Security > Open Anyway.

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/__FOLDER__"
EXT_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST="$EXT_DIR/__FOLDER__"

say_dialog() {
  osascript -e "display dialog \"$1\" with title \"__NAME__\" buttons {\"OK\"} default button \"OK\" with icon $2" >/dev/null 2>&1
}

echo "Installing __NAME__..."

if [ ! -d "$SRC" ]; then
  say_dialog "Installer files are missing. Unzip the whole download first, then run this installer from inside that folder." stop
  exit 1
fi

if [ -L "$DEST" ]; then
  say_dialog "A development copy of __NAME__ is already linked on this Mac. Nothing was changed." caution
  exit 0
fi

# Allow Illustrator to load this unsigned panel
for v in 9 10 11 12 13; do
  defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1
done

# Copy the panel into Illustrator's extensions folder, replacing any older version
mkdir -p "$EXT_DIR"
rm -rf "$DEST"
if ! cp -R "$SRC" "$DEST"; then
  say_dialog "Could not copy the panel into the Adobe extensions folder." stop
  exit 1
fi
xattr -dr com.apple.quarantine "$DEST" 2>/dev/null

if pgrep -xq "Adobe Illustrator"; then
  NOTE="Quit and reopen Illustrator, then open Window > Extensions > __NAME__."
else
  NOTE="Open Illustrator, then choose Window > Extensions > __NAME__."
fi

echo "Done. You can close this window."
say_dialog "__NAME__ is installed.\n\n$NOTE" note
