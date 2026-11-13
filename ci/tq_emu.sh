#!/bin/bash
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
python3 -m pip install -q grpcio
adb install -r ci/app-debug.apk
adb shell pm grant net.wardyat.thabat android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
python3 ci/tq_run.py
adb logcat -d > ci/out/logcat.txt
adb exec-out screencap -p > ci/out/after.png
adb logcat -d > ci/out/logcat.txt
