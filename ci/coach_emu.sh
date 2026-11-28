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
       {'at':now+180000,'kind':'coach2','title':'هل صلّيت الفجر؟','body':'x','date':d,'prayer':'fajr','name':'الفجر'}]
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
echo "== at adhan"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5; adb shell dumpsys activity services $P | grep -E "ServiceRecord|isForeground" | head -5
sleep 125; adb exec-out screencap -p > ci/out/2_coach2.png
echo "== at coach2"; adb shell dumpsys activity activities | grep -E "AlarmActivity|ResumedActivity" | head -5
echo "== saved log"; adb shell cat /data/data/$P/shared_prefs/coach_alarm.xml | grep 'name="log"'
adb logcat -d > ci/out/logcat.txt
echo "== errors"; grep -nE "FATAL|AndroidRuntime|coach|AlarmReceiver|AlarmService|AlarmActivity|ForegroundService|Background start|BAL|$P.*(Exception|denied)" ci/out/logcat.txt | cut -c1-260 | head -80
echo "== upload"; grep -E " coach *: sync" ci/out/logcat.txt | cut -c1-120 | head -8
