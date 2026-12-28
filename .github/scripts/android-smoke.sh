#!/usr/bin/env bash
# Runs on GitHub's virtual Android phone (see .github/workflows/android.yml).
# Installs the debug APK, turns on airplane mode to prove the app works offline,
# then drives the app through Chrome DevTools to open every page.
set -euo pipefail
OUT=smoke
mkdir -p "$OUT"
PKG=io.github.m4roon3d.fizzbox

adb install -r fizzbox-debug.apk
adb shell cmd connectivity airplane-mode enable || adb shell settings put global airplane_mode_on 1
adb shell svc wifi disable || true
adb shell svc data disable || true
echo "Airplane mode: $(adb shell settings get global airplane_mode_on | tr -d '\r')"
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 15

PID=$(adb shell pidof "$PKG" | tr -d "\r" || true)
if [ -z "$PID" ]; then
  echo "::error::fizzbox. closed right after it started"
  adb logcat -d > "$OUT/logcat.txt"
  exit 1
fi
SOCKET=$(adb shell cat /proc/net/unix | tr -d "\r" | grep -o "webview_devtools_remote_$PID" | head -1 || true)
if [ -z "$SOCKET" ]; then SOCKET="webview_devtools_remote_$PID"; fi
adb forward tcp:9222 "localabstract:$SOCKET"

status=0
node .github/scripts/android-smoke.mjs "$OUT" || status=$?
adb logcat -d > "$OUT/logcat.txt"
exit $status
