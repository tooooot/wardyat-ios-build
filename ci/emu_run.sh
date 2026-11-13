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
if [ "${OFFLINE:-0}" = "1" ]; then
  adb shell svc wifi disable; adb shell svc data disable; adb shell cmd connectivity airplane-mode enable || true
  sleep 3; echo "NET after disable:"; adb shell ping -c 1 -W 2 8.8.8.8 || echo "NO NETWORK (expected)"
  adb shell dumpsys connectivity | grep -i -E "NetworkAgentInfo|state:" | head -5
fi
i=0
for RUN in "normal 0" "fast 0"; do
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
grep -E "chromium|Capacitor/Console|RecognitionClient|plugin error|FinalS3|NO_SPEECH|AudioRecordSource" ci/out/logcat.txt | cut -c1-220 > ci/out/logcat_speech.txt
