#!/bin/bash
# Builds dist/Glyphwall.app (universal: Apple silicon + Intel), a zip of it, and a drag-to-install disk image.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
OUT="$ROOT/dist"
APP="$OUT/Glyphwall.app"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$OUT"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

echo "› compiling (arm64 + x86_64)"
for arch in arm64 x86_64; do
  swiftc -O -whole-module-optimization -target "$arch-apple-macos13.0" \
    -framework Cocoa -framework WebKit -framework ServiceManagement -framework JavaScriptCore \
    -framework CoreAudio -framework Accelerate \
    main.swift Bands.swift Ears.swift -o "$TMP/Glyphwall-$arch"
done
lipo -create "$TMP/Glyphwall-arm64" "$TMP/Glyphwall-x86_64" -output "$APP/Contents/MacOS/Glyphwall"

echo "› bundling"
cp Info.plist "$APP/Contents/Info.plist"
# the library page, its catalog, the shared engine and every wallpaper (pages, schemas, thumbnails)
rsync -a --exclude '.DS_Store' "$ROOT/web/" "$APP/Contents/Resources/web/"
if [ -f icon/AppIcon.icns ]; then cp icon/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"; fi

echo "› signing (ad-hoc; use a Developer ID identity for distribution)"
IDENTITY="${CODESIGN_IDENTITY:--}"
if [ "$IDENTITY" = "-" ]; then
  codesign --force --deep --sign - "$APP"
else
  codesign --force --deep --options runtime --timestamp --sign "$IDENTITY" "$APP"
fi

echo "› zipping"
rm -f "$OUT/Glyphwall-macOS.zip"
ditto -c -k --keepParent "$APP" "$OUT/Glyphwall-macOS.zip"

echo "› disk image"
STAGE="$TMP/dmg"
mkdir -p "$STAGE"
ditto "$APP" "$STAGE/Glyphwall.app"
ln -s /Applications "$STAGE/Applications"
cat > "$STAGE/READ ME FIRST.txt" <<'TXT'
Glyphwall: live wallpapers made of text

1. Drag "Glyphwall" onto the Applications folder.
2. Open it from Applications. The library opens: pick a wallpaper, customise it, press "Set as wallpaper".
   Later, open the library from Launchpad, Spotlight, or the Glyphwall icon in the menu bar.

If macOS says it "can't be opened because it is from an unidentified developer":
  right-click (or Control-click) Glyphwall > Open > Open.
You only do this once. (Or: System Settings > Privacy & Security > "Open Anyway".)

Coming from Crimson Eye? It is one of the wallpapers now, with your settings carried over.
Glyphwall offers to move the old Crimson Eye app to the Bin so the two don't fight over the desktop.

It starts by itself at login. To stop that: menu bar icon > Open at Login.
To remove it: menu bar icon > Quit Glyphwall, then drag Glyphwall from Applications to the Bin.
TXT
rm -f "$OUT/Glyphwall-macOS.dmg"
hdiutil create -quiet -volname "Glyphwall" -srcfolder "$STAGE" -fs HFS+ -format UDZO -imagekey zlib-level=9 "$OUT/Glyphwall-macOS.dmg"

echo "✓ $APP"
echo "✓ $OUT/Glyphwall-macOS.zip"
echo "✓ $OUT/Glyphwall-macOS.dmg"
