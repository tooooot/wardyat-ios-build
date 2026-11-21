#!/bin/bash
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
set -x
python3 -m pip install -q grpcio
adb install -r ci/thabat-debug.apk
adb shell pm grant net.wardyat.thabat android.permission.RECORD_AUDIO
adb emu avd hostmicoff || true
adb shell am start -n net.wardyat.thabat/.MainActivity; sleep 15; adb exec-out screencap -p > ci/out/app-start.png
if [ "${MODE:-}" = "bench" ]; then
  if [ -n "${WAV_URL:-}" ]; then   # WAV_URL = name=url,name=url (أصوات المالك برابط مؤقت)
    mkdir -p ci/labn_audio; for kv in ${WAV_URL//,/ }; do curl -sfL -o "ci/labn_audio/${kv%%=*}.wav" "${kv#*=}" && ls -la "ci/labn_audio/${kv%%=*}.wav"; done
    export ITEMS=$(for kv in ${WAV_URL//,/ }; do printf "%s," "${kv%%=*}"; done); export RUNS=${RUNS:-4}
  fi
  for iso in ${ISO_LIST:-0}; do ISO=$iso PKG=net.wardyat.thabat ACT=net.wardyat.thabat/net.wardyat.labn.Tilawa TAG=${TAG:-thabat}_$iso python3 ci/bench/run_bench.py; done
elif [ "${MODE:-}" = "truth" ]; then
  n=0; for iso in ${ISO_LIST:-0}; do n=$((n+1)); ISO=$iso TAG=${iso}_$n python3 ci/thabat_mod_truth.py; sleep 4; done
elif [ -n "${WAV_URL:-}" ]; then
  mkdir -p ci/labn_audio; curl -sfL -o ci/labn_audio/owner.wav "$WAV_URL" && ls -la ci/labn_audio/owner.wav
  python3 ci/thabat_mod_owner.py
else
  python3 ci/thabat_mod_run.py
  python3 ci/thabat_mod_tilawa.py
fi
adb logcat -d > ci/out/logcat.txt
