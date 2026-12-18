#!/bin/bash
# Builds the Windows app and its installer. Works on macOS, Linux and Windows (Git Bash) with the .NET 8+ SDK:
# the app targets .NET Framework 4.8, which ships with Windows 10/11, so nothing Windows-only is needed to build it.
#   dist/Glyphwall-Setup.exe                the installer (per-user, no administrator rights)
#   dist/Glyphwall-Windows-portable.zip     the same files, unzip anywhere and run Glyphwall.exe
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
OUT="$ROOT/dist"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

echo "› building the app"
dotnet build host -c Release -o "$TMP/host" -v q -nologo

echo "› staging"
APP="$TMP/app"
mkdir -p "$APP/web"
cp "$TMP/host/Glyphwall.exe" "$TMP/host/Glyphwall.exe.config" "$APP/"
cp "$TMP/host/Microsoft.Web.WebView2.Core.dll" "$TMP/host/Microsoft.Web.WebView2.WinForms.dll" "$APP/"
cp -R "$TMP/host/runtimes" "$APP/runtimes"
cp -R "$ROOT/web/." "$APP/web/"
find "$APP/web" -name .DS_Store -delete
cp "$ROOT/LICENSE" "$APP/LICENSE.txt"
cp "$ROOT/THIRD-PARTY.md" "$APP/THIRD-PARTY.txt"
(cd "$APP" && rm -f "$TMP/payload.zip" && zip -qr -X "$TMP/payload.zip" .)

echo "› building the installer"
dotnet build installer -c Release -o "$TMP/setup" -p:PayloadZip="$TMP/payload.zip" -v q -nologo
cp "$TMP/setup/Glyphwall-Setup.exe" "$OUT/Glyphwall-Setup.exe"

echo "› portable zip"
rm -f "$OUT/Glyphwall-Windows-portable.zip"
(cd "$APP" && zip -qr -X "$OUT/Glyphwall-Windows-portable.zip" .)

ls -la "$OUT/Glyphwall-Setup.exe" "$OUT/Glyphwall-Windows-portable.zip" | awk '{print "✓", $5, $9}'
