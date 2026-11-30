#!/bin/bash
# يختبر منبّه المدرّب الأصلي من ملف APK الموزَّع نفسه: يزرع موعدين ويرى هل يرنّ ويملأ الشاشة.
mkdir -p ci/out; exec > >(tee ci/out/run.log) 2>&1
P=net.wardyat.thabat.coach; C=net.wardyat.thabat
adb root; sleep 5
adb install -g ci/coach.apk || exit 1
adb shell getprop ro.build.version.release
adb shell appops set $P SYSTEM_ALERT_WINDOW allow
adb shell am start -n $P/$C.MainActivity; sleep 25
adb exec-out screencap -p > ci/out/0_app.png
echo "== alarms after app launch"; adb shell dumpsys alarm | grep -B2 -A4 "$P" | head -30
adb shell am force-stop $P
NOW=$(adb shell date +%s | tr -d '\r'); D=$(adb shell date +%F | tr -d '\r')
python3 - "$NOW" "$D" <<'PY'
import json,sys,html
now=int(sys.argv[1])*1000; d=sys.argv[2]
items=[{'at':now+40000,'kind':'pre','title':'حصتك قبل أذان الفجر','body':'x','date':d,'prayer':'fajr','name':'الفجر'},
       {'at':now+60000,'kind':'adhan','title':'حان وقت صلاة الفجر','body':'x','date':d,'prayer':'fajr','name':'الفجر'},
       {'at':now+180000,'kind':'coach2','title':'هل صلّيت الفجر؟','body':'x','date':d,'prayer':'fajr','name':'الفجر'},
       {'at':now+300000,'kind':'adhan','title':'حان وقت صلاة الظهر','body':'x','date':d,'prayer':'dhuhr','name':'الظهر'},
       {'at':now+420000,'kind':'adhan','title':'حان وقت صلاة العصر','body':'x','date':d,'prayer':'asr','name':'العصر'}]
m={'adhans':json.dumps([now+60000]),'url':'https://thabat.wardyat.net/api/v2/kids/emutest/alarmlog','session':'emulator-fake','list':json.dumps(items,ensure_ascii=False),'done':'{}','tasks':json.dumps({d:[{'id':'word','name':'الكلمة'}]},ensure_ascii=False)}
open('ci/out/coach_alarm.xml','w').write("<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n"+''.join(f'<string name="{k}">{html.escape(v)}</string>\n' for k,v in m.items())+'</map>\n')
PY
U=$(adb shell stat -c %u /data/data/$P | tr -d '\r')
adb shell mkdir -p /data/data/$P/shared_prefs
adb push ci/out/coach_alarm.xml /data/data/$P/shared_prefs/coach_alarm.xml
adb shell "chown -R $U:$U /data/data/$P/shared_prefs; restorecon -R /data/data/$P/shared_prefs"
adb logcat -c
adb shell input keyevent HOME
adb shell am broadcast -f 0x20 -n $P/$C.AlarmReceiver
sleep 4
echo "== alarms after scheduling"; adb shell dumpsys alarm | grep -B3 -A5 "$P" | head -40
adb shell input keyevent 223
sleep 45; echo "== pre (knocks)"; echo "-- playing: $(adb shell dumpsys audio | grep 'AudioPlaybackConfiguration' | grep 'USAGE_ALARM' | grep -c 'state:started')"; adb exec-out screencap -p > ci/out/0b_pre.png
sleep 30; adb exec-out screencap -p > ci/out/1_adhan.png
playing() { echo "-- playing alarm players: $(adb shell dumpsys audio | grep 'AudioPlaybackConfiguration' | grep 'USAGE_ALARM' | grep -c 'state:started')"; }
echo "== power button"; playing; adb shell input keyevent 26; sleep 4; playing; adb logcat -d -s coach | grep quiet
adb shell input keyevent 224; sleep 2
echo "== at adhan"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5; adb shell dumpsys activity services $P | grep -E "ServiceRecord|isForeground" | head -5
sleep 125; adb exec-out screencap -p > ci/out/2_coach2.png
echo "== at coach2"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5
sleep 105; echo "== volume button"; playing; adb shell input keyevent 25; sleep 4; playing; adb logcat -d -s coach | grep quiet
adb exec-out screencap -p > ci/out/3_after_volume.png
sleep 125; echo "== screen button"; playing; adb exec-out screencap -p > ci/out/4_stop_button.png
python3 -c "import PIL" 2>/dev/null || pip install -q pillow
XY=$(python3 - <<'PY'
from PIL import Image
im=Image.open('ci/out/4_stop_button.png').convert('RGB'); W,H=im.size; px=im.load()
pts=[(x,y) for y in range(0,H,3) for x in range(0,W,3) if abs(px[x,y][0]-229)<8 and abs(px[x,y][1]-72)<8 and abs(px[x,y][2]-77)<8]
if len(pts)>200: print(sum(p[0] for p in pts)//len(pts), (min(p[1] for p in pts)+max(p[1] for p in pts))//2)
PY
)
echo "button at: $XY"; [ -n "$XY" ] && adb shell input tap $XY; sleep 4; playing; adb exec-out screencap -p > ci/out/5_after_button.png; adb logcat -d -s coach | grep quiet
adb logcat -d > ci/out/logcat.txt
echo "== saved log"; adb shell cat /data/data/$P/shared_prefs/coach_alarm.xml | grep 'name="log"'
adb logcat -d > ci/out/logcat.txt
echo "== alarms set now: $(adb shell dumpsys alarm | grep -c "RTC_WAKEUP.*$P")"
echo "== battery permission"; adb shell dumpsys package $P | grep -m2 IGNORE_BATTERY
# فوات: نزرع موعداً سُلّم ومضى ولم يصل، ثم نغلق التطبيق قسراً ونوقظه
adb shell am force-stop $P
adb pull /data/data/$P/shared_prefs/coach_alarm.xml ci/out/p.xml >/dev/null
python3 - <<'PY'
import re,html
s=open('ci/out/p.xml',encoding='utf-8').read()
s=re.sub(r'\s*<string name="planned">.*?</string>','',s,flags=re.S)
s=s.replace('</map>','<string name="planned">'+html.escape('[{"at":1000000,"key":"x","kind":"adhan"}]')+'</string>\n</map>')
open('ci/out/p.xml','w',encoding='utf-8').write(s)
PY
adb push ci/out/p.xml /data/data/$P/shared_prefs/coach_alarm.xml >/dev/null
adb shell "chown $U:$U /data/data/$P/shared_prefs/coach_alarm.xml; restorecon /data/data/$P/shared_prefs/coach_alarm.xml"
adb shell am broadcast -f 0x20 -n $P/$C.AlarmReceiver; sleep 4
echo "== health events"; adb shell cat /data/data/$P/shared_prefs/coach_alarm.xml | grep 'name="log"' | grep -oE '(missed|exit|bucket)[^&]*' | head
echo "== errors"; grep -nE "FATAL|AndroidRuntime|coach|AlarmReceiver|AlarmService|AlarmActivity|ForegroundService|Background start|BAL|$P.*(Exception|denied)" ci/out/logcat.txt | cut -c1-260 | head -80
echo "== upload"; grep -E " coach *: sync" ci/out/logcat.txt | cut -c1-120 | head -8
