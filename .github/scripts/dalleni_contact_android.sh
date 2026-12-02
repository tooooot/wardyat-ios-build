# يشغّل النسخة المصغّرة (R8) على المحاكي ويستدعي منتقي جهات الاتصال عبر جسر التطبيق نفسه، ويطبع النتيجة في السجل (CP:)
P=net.wardyat.dalleni
APK=r8.apk
pip install -q websocket-client 2>/dev/null
adb install -r $APK >/dev/null
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
# جهة اتصال للاختيار
adb shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:
RID=$(adb shell content query --uri content://com.android.contacts/raw_contacts --projection _id | tail -1 | sed 's/.*_id=//' | tr -d '\r')
adb shell content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RID --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:TestPick
adb shell content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:$RID --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:0501234567 --bind data2:i:2
echo "CP: contact rid=$RID"
adb logcat -c
adb shell am start -n $P/.MainActivity; sleep 40
PID=$(adb shell pidof $P | tr -d '\r')
SOCK=$(adb shell cat /proc/net/unix | tr -d '\r' | grep -o "webview_devtools_remote_$PID" | head -1)
echo "CP: pid=$PID sock=$SOCK"
adb forward tcp:9222 localabstract:$SOCK
python3 - <<'PY' 2>&1 | sed 's/^/CP: py /'
import json,urllib.request,websocket,time,subprocess,re
def sh(c): return subprocess.run(c,shell=True,capture_output=True,text=True).stdout
tabs=json.load(urllib.request.urlopen('http://127.0.0.1:9222/json'))
print('CP: tabs',[t.get('url') for t in tabs])
ws=websocket.create_connection(tabs[0]['webSocketDebuggerUrl'],timeout=30,suppress_origin=True)
n=[0]
def ev(js,await_=False):
    n[0]+=1;ws.send(json.dumps({'id':n[0],'method':'Runtime.evaluate','params':{'expression':js,'awaitPromise':await_,'returnByValue':True}}))
    while True:
        r=json.loads(ws.recv())
        if r.get('id')==n[0]: return r
print('CP: probe',json.dumps(ev("JSON.stringify({dn:typeof window.dalleniNative,cap:typeof window.Capacitor,plugins:Object.keys((window.Capacitor&&Capacitor.Plugins)||{}),avail:(window.Capacitor&&Capacitor.isPluginAvailable)?Capacitor.isPluginAvailable('ContactPicker'):null,native:(window.Capacitor&&Capacitor.isNativePlatform)?Capacitor.isNativePlatform():null})").get('result',{}).get('result',{}).get('value')))
ev("window.__pc='pending';window.dalleniNative.pickContact().then(function(r){window.__pc=JSON.stringify(r)}).catch(function(e){window.__pc='ERR '+e})")
time.sleep(8)
print('CP: resumed',sh("adb shell dumpsys activity activities | grep -m2 -E 'mResumedActivity|topResumedActivity'").strip())
print('CP: ui1',sh("adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml").replace('><','>\n<')[:0])
x=sh("adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml")
m=re.search(r'text="TestPick"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
print('CP: found row',bool(m),'texts',re.findall(r'text="([^"]{1,30})"',x)[:12])
if m:
    cx=(int(m.group(1))+int(m.group(3)))//2;cy=(int(m.group(2))+int(m.group(4)))//2
    sh(f"adb shell input tap {cx} {cy}")
time.sleep(6)
print('CP: result',ev("window.__pc").get('result',{}).get('result',{}).get('value'))
print('CP: resumed2',sh("adb shell dumpsys activity activities | grep -m1 -E 'mResumedActivity|topResumedActivity'").strip())
PY
adb logcat -d > full_log.txt
echo "CP: errors:"; grep -E "ContactPicker|Capacitor/Plugin|FATAL EXCEPTION|ActivityNotFound|SecurityException" full_log.txt | head -12 | sed 's/^/CP: /'
echo "CP: console:"; grep -E "Capacitor/Console" full_log.txt | tail -8 | sed 's/^/CP: /'
