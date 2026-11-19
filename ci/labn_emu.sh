#!/bin/bash
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
python3 -m pip install -q grpcio
adb install -r ci/labn-debug.apk
adb shell pm grant net.wardyat.labn android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
python3 ci/labn_run.py
python3 ci/labn_tilawa.py
adb logcat -d > ci/out/logcat.txt
