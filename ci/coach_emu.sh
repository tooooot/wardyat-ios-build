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
items=[{'at':now+60000,'kind':'adhan','title':'حان وقت صلاة الفجر','body':'x','date':d,'prayer':'fajr','name':'الفجر'},
       {'at':now+180000,'kind':'coach2','title':'هل صلّيت الفجر؟','body':'x','date':d,'prayer':'fajr','name':'الفجر'},
       {'at':now+300000,'kind':'adhan','title':'حان وقت صلاة الظهر','body':'x','date':d,'prayer':'dhuhr','name':'الظهر'},
       {'at':now+420000,'kind':'adhan','title':'حان وقت صلاة العصر','body':'x','date':d,'prayer':'asr','name':'العصر'}]
m={'url':'https://thabat.wardyat.net/api/v2/kids/emutest/alarmlog','session':'emulator-fake','list':json.dumps(items,ensure_ascii=False),'done':'{}','tasks':json.dumps({d:[{'id':'word','name':'الكلمة'}]},ensure_ascii=False)}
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
sleep 75; adb exec-out screencap -p > ci/out/1_adhan.png
playing() { echo "-- playing alarm players: $(adb shell dumpsys audio | grep 'AudioPlaybackConfiguration' | grep 'USAGE_ALARM' | grep -c 'state:started')"; }
echo "== power button"; playing; adb shell input keyevent 26; sleep 4; playing; adb logcat -d -s coach | grep quiet
adb shell input keyevent 224; sleep 2
echo "== at adhan"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5; adb shell dumpsys activity services $P | grep -E "ServiceRecord|isForeground" | head -5
sleep 125; adb exec-out screencap -p > ci/out/2_coach2.png
echo "== at coach2"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5
sleep 105; echo "== volume button"; playing; adb shell input keyevent 25; sleep 4; playing; adb logcat -d -s coach | grep quiet
adb exec-out screencap -p > ci/out/3_after_volume.png
sleep 112; echo "== screen button"; playing; adb exec-out screencap -p > ci/out/4_stop_button.png
adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml > ci/out/u.xml
XY=$(python3 - <<'PY'
import re
for n in re.findall(r'<node [^>]*>', open('ci/out/u.xml',encoding='utf-8').read()):
    if 'أوقف الصوت' in n:
        a,b,c,d=map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups()); print((a+c)//2,(b+d)//2); break
PY
)
echo "button at: $XY"; [ -n "$XY" ] && adb shell input tap $XY; sleep 4; playing; adb exec-out screencap -p > ci/out/5_after_button.png; adb logcat -d -s coach | grep quiet
adb logcat -d > ci/out/logcat.txt
echo "== saved log"; adb shell cat /data/data/$P/shared_prefs/coach_alarm.xml | grep 'name="log"'
adb logcat -d > ci/out/logcat.txt
echo "== errors"; grep -nE "FATAL|AndroidRuntime|coach|AlarmReceiver|AlarmService|AlarmActivity|ForegroundService|Background start|BAL|$P.*(Exception|denied)" ci/out/logcat.txt | cut -c1-260 | head -80
echo "== upload"; grep -E " coach *: sync" ci/out/logcat.txt | cut -c1-120 | head -8
