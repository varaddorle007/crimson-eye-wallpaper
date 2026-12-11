#!/bin/bash
# Builds every package and collects the files to upload to a GitHub release in dist/release/.
# Needs: macOS with the Xcode command line tools (swiftc), the .NET SDK 8+, node, zip.
#   bash tools/release.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=dist/release
bash macos/build.sh
bash windows/build.sh
node tools/build-windows.mjs

rm -rf "$OUT"; mkdir -p "$OUT"
cp dist/CrimsonEye-macOS.dmg dist/CrimsonEye-macOS.zip "$OUT/"
cp dist/CrimsonEye-Setup.exe dist/CrimsonEye-Windows-portable.zip "$OUT/"
cp dist/CrimsonEye-Lively.zip "$OUT/"
(cd dist && rm -f "../$OUT/CrimsonEye-WallpaperEngine.zip" && zip -qr -X "../$OUT/CrimsonEye-WallpaperEngine.zip" CrimsonEye-WallpaperEngine)
(cd "$OUT" && shasum -a 256 * | sed 's/  / */' > SHA256SUMS.txt && cat SHA256SUMS.txt)
