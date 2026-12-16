#!/usr/bin/env bash
# Runs the instrumented download tests on the booted emulator and prints everything into the job log.
set -u
PKG=com.aboalhussn.downloadtube
APK=android/app/build/outputs/apk/debug/app-x86_64-debug.apk
TAPK=android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
CLASS=${E2E_CLASS:-com.aboalhussn.downloadtube.DownloadE2ETest}

adb logcat -G 16M || true
adb shell svc power stayon true || true
adb shell settings put system screen_off_timeout 1800000 || true
adb shell input keyevent 82 || true
adb install -r -g "$APK" || exit 1
adb install -r -g "$TAPK" || exit 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS || true
adb logcat -c || true

RUNNER=$PKG.test/androidx.test.runner.AndroidJUnitRunner

echo "::group::phase 1: bundled yt-dlp repro (auto-update disabled)"
adb shell run-as $PKG mkdir -p files
adb shell run-as $PKG touch files/no-auto-update && adb shell run-as $PKG ls -la files
timeout 20m adb shell am instrument -w -r -e class com.aboalhussn.downloadtube.BundledReproTest $RUNNER | tee instr-repro.txt
echo "::endgroup::"
adb shell run-as $PKG rm -f files/no-auto-update
adb shell run-as $PKG rm -f shared_prefs/engine.xml
adb shell am force-stop $PKG
sleep 2

echo "::group::phase 2: main suite (fresh process, app auto-updates yt-dlp by itself)"
timeout 48m adb shell am instrument -w -r -e class "$CLASS" $RUNNER | tee instr.txt
echo "::endgroup::"

echo "===================== E2E RESULTS ====================="
adb shell cat /sdcard/Android/data/$PKG/files/e2e-results.txt 2>/dev/null | tee results.txt
grep -h "E2E_RESULT" results.txt >/dev/null 2>&1 || adb logcat -d -s DT.E2E:I | grep E2E_RESULT | tee results.txt
echo "======================================================="
{ echo '### DownloadTube E2E'; echo '```'; cat results.txt; echo '```'; } >> "$GITHUB_STEP_SUMMARY" || true

echo "::group::app logcat (DT.*, crashes)"
adb logcat -d -v time -s DT.E2E:V DT.Service:V DT.Engine:V DT.Store:V AndroidRuntime:E ActivityManager:W | tail -n 2500
echo "::endgroup::"

echo "::group::instrumentation failures"
grep -n -A25 "INSTRUMENTATION_STATUS: stack=" instr.txt | head -n 400
echo "::endgroup::"
tail -n 8 instr.txt

if grep -q "FAILURES!!!" instr.txt || grep -q "INSTRUMENTATION_FAILED\|Process crashed" instr.txt || ! grep -q "^OK (" instr.txt; then
  echo "E2E: some tests FAILED"
  exit 1
fi
echo "E2E: all tests passed (blocked cases are reported as skipped)"
