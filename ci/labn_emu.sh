#!/bin/bash
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
python3 -m pip install -q grpcio
adb install -r ci/labn-debug.apk
adb shell pm grant net.wardyat.labn android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
if [ "${MODE:-}" = "bench" ]; then
  PKG=net.wardyat.labn ACT=net.wardyat.labn/.Tilawa TAG=${TAG:-labn} python3 ci/bench/run_bench.py
elif [ "${MODE:-}" = "truth" ]; then
  PKG=net.wardyat.labn ACT=net.wardyat.labn/.Tilawa python3 ci/thabat_mod_truth.py
else
  python3 ci/labn_run.py
  python3 ci/labn_tilawa.py
fi
adb logcat -d > ci/out/logcat.txt
