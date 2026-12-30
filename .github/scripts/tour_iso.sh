#!/bin/bash
# ينتظر انتهاء السيناريو الكبير على الويب (الخادم المعزول يبقى حيّاً)، ثم يجول التطبيق الحقيقي على كل الأدوار ببياناته
for i in $(seq 1 1500); do [ -f /tmp/keep.ready ] && break; sleep 2; done
echo "web big ok flag: $(cat /tmp/keep.ready 2>/dev/null)"; cp /tmp/vis/run.log "$OUT/web_big.log" 2>/dev/null
curl -s -o /dev/null -w 'host healthz %{http_code}\n' http://127.0.0.1:8080/healthz; adb shell 'ping -c1 -W3 moallem.10.0.2.2.nip.io' | head -2
python3 .github/scripts/dalleni_tour_android.py
touch /tmp/keep.done
