# يشغّل النسخة المصغّرة (R8) على المحاكي ويستدعي دخول Google الأصلي عبر جسر التطبيق نفسه (GoogleSignInPlugin الحقيقي)
# لا يوجد حساب Google على هذا المحاكي عمداً — الهدف فحص سلامة الربط (العميل/الاعتمادية/التسجيل) لا إكمال الدخول فعلياً
P=net.wardyat.dalleni
APK=r8.apk
pip install -q websocket-client 2>/dev/null
adb install -r $APK >/dev/null

# جلب client_id و nonce حقيقيين من خادم معلم المباشر (نفس ما يفعله التطبيق عند الضغط على «دخول Google»)
START=$(curl -s -X POST https://moallem.wardyat.net/api/auth/start -H "content-type: application/json" -d '{"provider":"google"}')
echo "CP: start=$START"
CLIENT_ID=$(python3 -c "import json,urllib.parse as u;d=json.loads('''$START''');q=dict(u.parse_qsl(u.urlparse(d['url']).query));print(q['client_id'])")
NONCE=$(python3 -c "import json,urllib.parse as u;d=json.loads('''$START''');q=dict(u.parse_qsl(u.urlparse(d['url']).query));print(q['nonce'])")
echo "CP: client_id=$CLIENT_ID nonce=$NONCE"

adb logcat -c
adb shell am start -n $P/.MainActivity; sleep 40
PID=$(adb shell pidof $P | tr -d '\r')
SOCK=$(adb shell cat /proc/net/unix | tr -d '\r' | grep -o "webview_devtools_remote_$PID" | head -1)
echo "CP: pid=$PID sock=$SOCK"
adb forward tcp:9222 localabstract:$SOCK
CLIENT_ID="$CLIENT_ID" NONCE="$NONCE" python3 - <<'PY' 2>&1 | sed 's/^/CP: py /'
import json, urllib.request, websocket, time, subprocess, os
def sh(c): return subprocess.run(c, shell=True, capture_output=True, text=True).stdout
tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9222/json'))
print('CP: tabs', [t.get('url') for t in tabs])
ws = websocket.create_connection(tabs[0]['webSocketDebuggerUrl'], timeout=30, suppress_origin=True)
n = [0]
def ev(js, await_=False):
    n[0] += 1
    ws.send(json.dumps({'id': n[0], 'method': 'Runtime.evaluate', 'params': {'expression': js, 'awaitPromise': await_, 'returnByValue': True}}))
    while True:
        r = json.loads(ws.recv())
        if r.get('id') == n[0]:
            return r
probe = ev("JSON.stringify({dn:typeof window.dalleniNative,cap:typeof window.Capacitor,plugins:Object.keys((window.Capacitor&&Capacitor.Plugins)||{}),avail:(window.Capacitor&&Capacitor.isPluginAvailable)?Capacitor.isPluginAvailable('GoogleSignIn'):null,native:(window.Capacitor&&Capacitor.isNativePlatform)?Capacitor.isNativePlatform():null})")
print('CP: probe', json.dumps(probe.get('result', {}).get('result', {}).get('value')))
client_id = os.environ['CLIENT_ID']
nonce = os.environ['NONCE']
js = "window.__gs='pending';window.dalleniNative.googleSignIn(%s,%s).then(function(r){window.__gs=JSON.stringify(r)}).catch(function(e){window.__gs='ERR '+e})" % (json.dumps(client_id), json.dumps(nonce))
ev(js)
val = None
for i in range(15):
    time.sleep(2)
    val = ev("window.__gs").get('result', {}).get('result', {}).get('value')
    if val != 'pending':
        break
print('CP: result', val, 'after', (i + 1) * 2, 's')
PY
adb logcat -d > full_log.txt
echo "CP: نتائج السجل ذات الصلة:"
grep -E "GoogleSignInPlugin|CredentialManager|GetCredentialException|NoCredentialException|GetCredentialProviderConfigurationException|GoogleIdTokenCredential|FATAL EXCEPTION|Capacitor/Plugin" full_log.txt | head -25 | sed 's/^/CP: /'
