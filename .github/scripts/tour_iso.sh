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
  # تسجيل شاشة حقيقي متصل من المحاكي (شرائح ≤170ث تُدمج بعد الجولة)
  rm -f /tmp/rec.stop; ( i=0; while [ ! -f /tmp/rec.stop ]; do adb shell screenrecord --bit-rate 3000000 --size 540x1200 --time-limit 170 /sdcard/r$i.mp4; i=$((i+1)); done ) > "$OUT/rec.log" 2>&1 &
  sleep 3
  if [ -n "$BUNDLED" ]; then for c in "1 Test Tech One 0551110001" "2 Test Tech Two 0551110002" "3 Test Tech Three 0551110003"; do set -- $c; id=$1; nm="$2 $3 $4"; ph=$5; adb shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:; adb shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$id --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:'$nm'"; adb shell "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$id --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:$ph --bind data2:i:2"; done; adb shell content query --uri content://com.android.contacts/data/phones --projection display_name:data1 > "$OUT/contacts.txt" 2>&1; fi
  if [ -n "$BUNDLED" ]; then adb push apps/dalleni-scenario/proof_photo.png /sdcard/Pictures/proof_photo.png; adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/proof_photo.png >/dev/null; LOCAL_APPIUM=1 python3 .github/scripts/dalleni_bundled_tour.py; else LOCAL_APPIUM=1 python3 .github/scripts/dalleni_tour_bs.py; fi
  touch /tmp/rec.stop; adb shell pkill -2 screenrecord; sleep 6
  if [ -n "$BUNDLED" ]; then mkdir -p "$OUT/server"; cp -r /tmp/vis/vis-db/eye "$OUT/server/" 2>/dev/null; cp /tmp/vis/vis-db/problems.jsonl /tmp/vis/vis-db/devdiag.json "$OUT/server/" 2>/dev/null; ls -R /tmp/vis/vis-db | head -30 > "$OUT/server/ls.txt"; fi
  mkdir -p "$OUT"; cp -r out/* "$OUT"/ 2>/dev/null
  mkdir -p /tmp/recs; n=0; for i in $(seq 0 19); do adb pull /sdcard/r$i.mp4 /tmp/recs/r$i.mp4 >/dev/null 2>&1 && echo "file '/tmp/recs/r$i.mp4'" >> /tmp/recs/list.txt; done
  [ -s /tmp/recs/list.txt ] && ffmpeg -y -loglevel error -f concat -safe 0 -i /tmp/recs/list.txt -c copy "$OUT/screen_recording.mp4"; ls -la "$OUT/screen_recording.mp4" >> "$OUT/diag.txt" 2>&1
else
  python3 .github/scripts/dalleni_tour_android.py
fi
touch /tmp/keep.done
