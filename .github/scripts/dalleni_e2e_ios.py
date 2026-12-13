#!/usr/bin/env python3
"""معلم: رحلة الدعوة على محاكي iOS (آيفون/آيباد) بالتطبيق الحقيقي. لا كود اختبار في التطبيق: الجلسة تُكتب في تخزين WebKit خارجياً."""
import glob, json, os, sqlite3, subprocess, time, urllib.request
BASE = 'https://moallem.wardyat.net'; S = os.environ['LAB_SECRET']; BID = 'net.wardyat.dalleni'
KINDS = [k for k in os.environ.get('KINDS', '').split(',') if k]
NAME, RT, TAG = os.environ['DEV_NAME'], os.environ['DEV_RT'], os.environ['DEV_TAG']
OUT = 'out'; os.makedirs(OUT, exist_ok=True)

def sh(*a, t=180):
    r = subprocess.run(a, capture_output=True, text=True, timeout=t); return (r.stdout + r.stderr).strip()
def http(p, m='POST'):
    q = urllib.request.Request(f'{BASE}/lab5/{S}/e2e/{p}', method=m, data=b'' if m == 'POST' else None); q.add_header('User-Agent', 'curl/8')
    return json.load(urllib.request.urlopen(q, timeout=30))
def shot(U, name): sh('xcrun', 'simctl', 'io', U, 'screenshot', f'{OUT}/{name}.png')
def running(U): return any(('UIKitApplication:' + BID) in l for l in sh('xcrun', 'simctl', 'spawn', U, 'launchctl', 'list').split('\n'))

def ui(U):
    try: return json.loads(sh('axe', 'describe-ui', '--udid', U))
    except Exception: return []
def walk(n, out):
    if isinstance(n, list):
        for x in n: walk(x, out)
    elif isinstance(n, dict):
        out.append(n); walk(n.get('children') or [], out)
    return out
def tap_label(U, labels, tries=1):
    for _ in range(tries):
        for n in walk(ui(U), []):
            lab = (n.get('AXLabel') or '').strip()
            f = n.get('frame') or {}
            if lab in labels and f.get('width'):
                sh('axe', 'tap', '-x', str(int(f['x'] + f['width'] / 2)), '-y', str(int(f['y'] + f['height'] / 2)), '--udid', U); return lab
        time.sleep(1.5)
    return None

types = sh('xcrun', 'simctl', 'list', 'devicetypes')
tid = next((l.split('(')[-1].rstrip(')') for l in types.split('\n') if l.strip().startswith(NAME + ' (com') or l.strip().split(' (com')[0] == NAME), None)
if not tid:
    json.dump({'device': NAME, 'error': 'devicetype not found', 'types': [l for l in types.split('\n') if 'iPad' in l or 'iPhone' in l]}, open(f'{OUT}/result.json', 'w'), ensure_ascii=False); raise SystemExit(0)
U = sh('xcrun', 'simctl', 'create', f'e2e-{TAG}', tid, f'com.apple.CoreSimulator.SimRuntime.iOS-{RT}').split('\n')[-1]
print('udid', U); print(sh('xcrun', 'simctl', 'boot', U)); sh('xcrun', 'simctl', 'bootstatus', U, '-b', t=600)
sh('xcrun', 'simctl', 'install', U, 'App.app')
ver = sh('xcrun', 'simctl', 'list', 'devices', '-j')
res = {'device': NAME, 'runtime': RT, 'runs': []}

def inject(tok):
    c = sh('xcrun', 'simctl', 'get_app_container', U, BID, 'data')
    fs = glob.glob(f'{c}/Library/WebKit/{BID}/WebsiteData/Default/*/*/LocalStorage/localstorage.sqlite3')
    done = []
    for f in fs:
        db = sqlite3.connect(f)
        rows = db.execute('select key,typeof(value),length(value) from ItemTable').fetchall()
        db.execute('delete from ItemTable where key=?', ('flutter.token',))
        db.execute('insert into ItemTable(key,value) values(?,?)', ('flutter.token', json.dumps(tok).encode('utf-16-le')))
        db.commit(); db.close(); done.append({'file': f.split('/')[-4], 'rows_before': rows[:12]})
    return done

# أول تشغيل: ينشئ التخزين
sh('xcrun', 'simctl', 'launch', U, BID); time.sleep(30); shot(U, 'first_launch'); sh('xcrun', 'simctl', 'terminate', U, BID)
for kind in KINDS:
    r = {'kind': kind}; t0 = time.time()
    try:
        new = http(f'new?kind={kind}'); iid = new['inviteId']; r['phone'] = new.get('phone')
        sh('xcrun', 'simctl', 'terminate', U, BID); sh('xcrun', 'simctl', 'uninstall', U, BID); sh('xcrun', 'simctl', 'install', U, 'App.app')
        sh('xcrun', 'simctl', 'launch', U, BID); time.sleep(25); sh('xcrun', 'simctl', 'terminate', U, BID)   # تخزين نظيف
        vid = subprocess.Popen(['xcrun', 'simctl', 'io', U, 'recordVideo', '--codec=h264', '--force', f'{OUT}/{kind}.mp4'])
        # 1) الرابط كما يفتحه النظام (https). نافذة «افتح في التطبيق؟» تُضغط Open كما يفعل المستخدم
        sh('xcrun', 'simctl', 'openurl', U, BASE + new['link']); time.sleep(5); shot(U, f'{kind}_1_https_5s')
        dis = tap_label(U, ("Don’t Allow", "Don't Allow", 'Allow Once'), tries=2)   # نافذة الموقع من أول تشغيل قد تغطي نافذة «افتح؟»
        r['dismissed'] = dis; time.sleep(2)
        r['prompt_tapped'] = tap_label(U, ('Open', 'فتح'), tries=5); time.sleep(12)
        r['app_after_https'] = running(U); shot(U, f'{kind}_2_after_open')
        if not r['app_after_https']:   # احتياط: المخطط المخصص، لنعرف أن الربط نفسه يعمل ولو فشل الرابط الشامل
            sh('xcrun', 'simctl', 'openurl', U, 'dalleni://l/' + new['link'].split('/')[-1]); time.sleep(5)
            r['scheme_tapped'] = tap_label(U, ('Open', 'فتح'), tries=3); time.sleep(12); r['app_after_scheme'] = running(U); shot(U, f'{kind}_2b_after_scheme')
        r['app_running'] = running(U); time.sleep(8)
        sh('xcrun', 'simctl', 'terminate', U, BID); time.sleep(2)
        r['inject'] = inject(new['token'])
        sh('xcrun', 'simctl', 'launch', U, BID); r['t_launch'] = round(time.time() - t0)
        bound = None; st = {}
        for i in range(45):
            time.sleep(4); st = http(f'state?id={iid}', 'GET')
            if i in (3, 8, 15): shot(U, f'{kind}_3_after_{(i+1)*4}s')
            if st.get('bound'): bound = round(time.time() - t0); break
        tap_label(U, ("Don’t Allow", "Don't Allow", 'Allow')); time.sleep(3); shot(U, f'{kind}_4_final'); r['bound_s'] = bound; r['state'] = {k: st.get(k) for k in ('bound', 'staff', 'partner', 'setupKey')}
        vid.terminate(); time.sleep(2)
    except Exception as e:
        r['error'] = repr(e)
    try: http(f'clean?id={iid}')
    except Exception: pass
    r['ok'] = bool(r.get('bound_s')); res['runs'].append(r); print(json.dumps(r, ensure_ascii=False))
json.dump(res, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
