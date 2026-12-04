#!/bin/bash
# Removes the __NAME__ panel from Adobe Illustrator.

DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/__FOLDER__"

if [ -L "$DEST" ]; then
  rm "$DEST"
elif [ -d "$DEST" ]; then
  rm -rf "$DEST"
else
  osascript -e 'display dialog "__NAME__ is not installed." with title "__NAME__" buttons {"OK"} default button "OK"' >/dev/null 2>&1
  exit 0
fi

echo "Removed. You can close this window."
osascript -e 'display dialog "__NAME__ was removed. Restart Illustrator to finish." with title "__NAME__" buttons {"OK"} default button "OK"' >/dev/null 2>&1
