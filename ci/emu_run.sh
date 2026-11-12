#!/bin/bash
# يعمل داخل المحاكي: يثبّت التطبيق، يمنحه إذن الميكروفون، يشغّله، ويبثّ التلاوة في الميكروفون الافتراضي
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
adb devices
adb shell pm list packages | grep -iE "google|speech|voice" | head -30
adb install -r ci/app-debug.apk
adb shell pm grant net.wardyat.thabat android.permission.RECORD_AUDIO
adb emu avd hostmicon || true
for RUN in normal fast; do
  adb shell am force-stop net.wardyat.thabat
  adb shell am start -n net.wardyat.thabat/.MainActivity
  sleep 25
  adb exec-out screencap -p > ci/out/before_$RUN.png
  ffmpeg -loglevel error -re -i ci/speech_$RUN.wav -f pulse -device vmic "tilawa_$RUN"
  sleep 6
  adb exec-out screencap -p > ci/out/after_$RUN.png
done
adb logcat -d > ci/out/logcat.txt
grep -iE "speech|recogni|audio|mic" ci/out/logcat.txt | tail -80 > ci/out/logcat_speech.txt
