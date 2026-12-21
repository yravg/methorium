#!/bin/sh
# Build the release binary and install it as ~/Applications/CadSwarmPlayer.app
# (macOS needs a .app bundle to open it from Finder / computer-use tools).
set -e
cd "$(dirname "$0")/.."
cargo build --release
pkill -x cad-swarm-player 2>/dev/null || true
APP="$HOME/Applications/CadSwarmPlayer.app"
mkdir -p "$APP/Contents/MacOS"
cp target/release/cad-swarm-player "$APP/Contents/MacOS/cad-swarm-player"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>CadSwarmPlayer</string>
  <key>CFBundleDisplayName</key><string>CAD Swarm Player</string>
  <key>CFBundleIdentifier</key><string>com.yravg.cadswarmplayer</string>
  <key>CFBundleExecutable</key><string>cad-swarm-player</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>0.1.0</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
codesign --force --sign - "$APP/Contents/MacOS/cad-swarm-player"
codesign --force --sign - "$APP"
echo "Installed $APP"
