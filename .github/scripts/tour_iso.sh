#!/bin/bash
# يشغّل السيناريو الكبير على الويب في خادم معزول (بعد إقلاع المحاكي مباشرة) ويُبقيه حيّاً، ثم يجول التطبيق الحقيقي على كل الأدوار ببياناته
mkdir -p /tmp/vis "$OUT"
KEEP_FILE=/tmp/keep SHELL3=1 nohup python3 apps/dalleni-scenario/visual.py apps/dalleni-server /tmp/vis/out full > /tmp/vis/run.log 2>&1 &
for i in $(seq 1 1500); do [ -f /tmp/keep.ready ] && break; sleep 2; done
echo "web big flag: $(cat /tmp/keep.ready 2>/dev/null)"; cp /tmp/vis/run.log "$OUT/web_big.log" 2>/dev/null
curl -s -o "$OUT/host_health.txt" -w 'host healthz %{http_code}\n' http://127.0.0.1:8080/healthz | tee -a "$OUT/diag.txt"
adb shell 'ping -c1 -W3 moallem.10.0.2.2.nip.io' 2>&1 | head -2 | tee -a "$OUT/diag.txt"
(echo "== ss"; ss -ltnp | grep -E "8080|node"; echo "== ps"; ps aux | grep -E "node|visual" | grep -v grep | cut -c1-120; echo "== run.log tail"; tail -5 /tmp/vis/run.log; echo "== server.log tail"; tail -5 /tmp/vis/out/server.log) >> "$OUT/diag.txt" 2>&1
if [ -n "$REHEARSAL" ]; then
  nohup appium --allow-insecure "uiautomator2:chromedriver_autodownload" > "$OUT/appium.log" 2>&1 &
  for i in $(seq 1 40); do curl -s http://127.0.0.1:4723/status >/dev/null && break; sleep 2; done
  LOCAL_APPIUM=1 python3 .github/scripts/dalleni_tour_bs.py
  mkdir -p "$OUT"; cp -r out/* "$OUT"/ 2>/dev/null
else
  python3 .github/scripts/dalleni_tour_android.py
fi
touch /tmp/keep.done
