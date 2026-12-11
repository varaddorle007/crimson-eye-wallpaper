#!/bin/bash
# Builds the Windows app and its installer. Works on macOS, Linux and Windows (Git Bash) with the .NET 8+ SDK:
# the app targets .NET Framework 4.8, which ships with Windows 10/11, so nothing Windows-only is needed to build it.
#   dist/CrimsonEye-Setup.exe                the installer (per-user, no administrator rights)
#   dist/CrimsonEye-Windows-portable.zip     the same files, unzip anywhere and run CrimsonEye.exe
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
OUT="$ROOT/dist"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

echo "› building the app"
dotnet build host -c Release -o "$TMP/host" -v q -nologo | grep -E "error|warn" || true

echo "› staging"
APP="$TMP/app"
mkdir -p "$APP/web"
cp "$TMP/host/CrimsonEye.exe" "$TMP/host/CrimsonEye.exe.config" "$APP/"
cp "$TMP/host/Microsoft.Web.WebView2.Core.dll" "$TMP/host/Microsoft.Web.WebView2.WinForms.dll" "$APP/"
cp -R "$TMP/host/runtimes" "$APP/runtimes"
cp "$ROOT/web/index.html" "$ROOT/web/schema.js" "$APP/web/"
cp "$ROOT/LICENSE" "$APP/LICENSE.txt"
cp "$ROOT/THIRD-PARTY.md" "$APP/THIRD-PARTY.txt"
(cd "$APP" && rm -f "$TMP/payload.zip" && zip -qr -X "$TMP/payload.zip" .)

echo "› building the installer"
dotnet build installer -c Release -o "$TMP/setup" -p:PayloadZip="$TMP/payload.zip" -v q -nologo | grep -E "error|warn" || true
cp "$TMP/setup/CrimsonEye-Setup.exe" "$OUT/CrimsonEye-Setup.exe"

echo "› portable zip"
rm -f "$OUT/CrimsonEye-Windows-portable.zip"
(cd "$APP" && zip -qr -X "$OUT/CrimsonEye-Windows-portable.zip" .)

ls -la "$OUT/CrimsonEye-Setup.exe" "$OUT/CrimsonEye-Windows-portable.zip" | awk '{print "✓", $5, $9}'
