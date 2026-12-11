#!/bin/bash
# Builds dist/Crimson Eye.app (universal: Apple silicon + Intel), a zip of it, and a drag-to-install disk image.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
OUT="$ROOT/dist"
APP="$OUT/Crimson Eye.app"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$OUT"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

echo "› compiling (arm64 + x86_64)"
for arch in arm64 x86_64; do
  swiftc -O -whole-module-optimization -target "$arch-apple-macos13.0" \
    -framework Cocoa -framework WebKit -framework ServiceManagement \
    main.swift -o "$TMP/CrimsonEye-$arch"
done
lipo -create "$TMP/CrimsonEye-arm64" "$TMP/CrimsonEye-x86_64" -output "$APP/Contents/MacOS/CrimsonEye"

echo "› bundling"
cp Info.plist "$APP/Contents/Info.plist"
mkdir -p "$APP/Contents/Resources/web"
cp "$ROOT/web/index.html" "$ROOT/web/schema.js" "$APP/Contents/Resources/web/"
if [ -f icon/AppIcon.icns ]; then cp icon/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"; fi

echo "› signing (ad-hoc; use a Developer ID identity for distribution)"
IDENTITY="${CODESIGN_IDENTITY:--}"
if [ "$IDENTITY" = "-" ]; then
  codesign --force --deep --sign - "$APP"
else
  codesign --force --deep --options runtime --timestamp --sign "$IDENTITY" "$APP"
fi

echo "› zipping"
rm -f "$OUT/CrimsonEye-macOS.zip"
ditto -c -k --keepParent "$APP" "$OUT/CrimsonEye-macOS.zip"

echo "› disk image"
STAGE="$TMP/dmg"
mkdir -p "$STAGE"
ditto "$APP" "$STAGE/Crimson Eye.app"
ln -s /Applications "$STAGE/Applications"
cat > "$STAGE/READ ME FIRST.txt" <<'TXT'
Crimson Eye

1. Drag "Crimson Eye" onto the Applications folder.
2. Open it from Applications. It has no Dock icon: look for the eye in the menu bar.

If macOS says it "can't be opened because it is from an unidentified developer":
  right-click (or Control-click) Crimson Eye > Open > Open.
You only do this once. (Or: System Settings > Privacy & Security > "Open Anyway".)

To start it at login: eye icon in the menu bar > Open at Login.
To remove it: menu bar eye > Quit, then drag Crimson Eye from Applications to the Bin.
TXT
rm -f "$OUT/CrimsonEye-macOS.dmg"
hdiutil create -quiet -volname "Crimson Eye" -srcfolder "$STAGE" -fs HFS+ -format UDZO -imagekey zlib-level=9 "$OUT/CrimsonEye-macOS.dmg"

echo "✓ $APP"
echo "✓ $OUT/CrimsonEye-macOS.zip"
echo "✓ $OUT/CrimsonEye-macOS.dmg"
