#!/bin/bash
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
python3 -m pip install -q grpcio
adb install -r ci/thabat-debug.apk
adb shell pm grant net.wardyat.thabat android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
adb shell am start -n net.wardyat.thabat/.MainActivity; sleep 15; adb exec-out screencap -p > ci/out/app-start.png
python3 ci/thabat_mod_run.py
python3 ci/thabat_mod_tilawa.py
adb logcat -d > ci/out/logcat.txt
