#!/bin/bash
# يعمل داخل المحاكي: يثبّت التطبيق، يمنحه إذن الميكروفون، يشغّله، ويحقن التلاوة في الميكروفون الافتراضي (gRPC)
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
adb devices
find / -name "emulator_controller*.proto" 2>/dev/null | head -3
"$ANDROID_HOME/emulator/emulator" -version | head -3
python3 -m pip install -q grpcio
(ss -ltnp 2>/dev/null | grep -E "8554|5554" ) || netstat -ltn | grep -E "8554|5554"
adb install -r ci/app-debug.apk
adb shell pm grant net.wardyat.thabat android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
i=0
for RUN in "normal 0" "normal 1" "fast 1"; do
  set -- $RUN; i=$((i+1))
  adb shell am force-stop net.wardyat.thabat
  adb shell am start -n net.wardyat.thabat/.MainActivity
  sleep 20
  echo "RUN $i $1 mode=$2 start $(date +%T)"
  python3 ci/inject.py ci/speech_$1.wav $2
  sleep 5
  adb exec-out screencap -p > ci/out/after_$i.png
done
adb logcat -d > ci/out/logcat.txt
grep -iE "speech|recogni|audio|mic|NO_SPEECH" ci/out/logcat.txt | tail -120 > ci/out/logcat_speech.txt
